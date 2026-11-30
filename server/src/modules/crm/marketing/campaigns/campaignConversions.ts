import type { Model, Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { logs } from '@observability/log';
import { AUDIENCE_LEAD_TYPES, type AudienceLeadType } from '../crmAudience/crmAudience.types';
import { crmAudienceService } from '../crmAudience/crmAudience.service';
import { accountsBehind, leadsAsPeople } from './campaignPeople';
import { campaignSettings } from './campaignSettings.service';
import { DAY_MS, type CampaignPersonType } from './campaign.types';
import { askInChunks } from './reach/reach.types';

/**
 * What a campaign brought in: the people who followed one of its links and then
 * booked, paid or signed up inside the attribution window. Read from records
 * that exist anyway, so nothing here has to be reported by an app.
 */

export interface Clicker {
  row_id: Types.ObjectId;
  person_type: CampaignPersonType;
  person_id: Types.ObjectId | null;
  clicked_at: Date;
}

export interface Conversion {
  conversions: number;
  revenue: number;
  converted_at: Date;
}

interface AccountClick extends Clicker {
  user_id: Types.ObjectId;
  /** A lead that had no account when it clicked converts by getting one. */
  is_lead: boolean;
}

interface Happened {
  user_id: Types.ObjectId;
  at: Date;
  counts: number;
  amount: number;
}

const isLeadType = (type: CampaignPersonType): type is AudienceLeadType => AUDIENCE_LEAD_TYPES.some((one) => one === type);

/** The account behind each click: their own, or the one their lead now has. */
async function accountClicks(clickers: readonly Clicker[]): Promise<AccountClick[]> {
  const own = clickers.filter((one) => one.person_type === 'USER' && one.person_id);
  const refs = clickers.flatMap((one) => (isLeadType(one.person_type) && one.person_id ? [{ lead_type: one.person_type, lead_id: one.person_id }] : []));
  const people = await leadsAsPeople(await crmAudienceService.leadsByRef(refs));
  const behind = await accountsBehind(people);
  const accountOf = new Map(people.map((person) => [`${person.type}:${String(person.id)}`, behind.get(person)?.id ?? null]));
  const leads = clickers.flatMap((one) => {
    const user_id = isLeadType(one.person_type) ? accountOf.get(`${one.person_type}:${String(one.person_id)}`) : null;
    return user_id ? [{ ...one, user_id, is_lead: true }] : [];
  });
  return [...own.map((one) => ({ ...one, user_id: one.person_id as Types.ObjectId, is_lead: false })), ...leads];
}

async function bookings(ids: readonly Types.ObjectId[], since: Date): Promise<Happened[]> {
  const rows = await askInChunks(ids, (chunk) =>
    PodMemberModel.find({ user_id: { $in: chunk }, joined_at: { $gte: since }, status: { $ne: 'BACKED_OUT' } })
      .select('user_id joined_at')
      .lean<{ user_id: Types.ObjectId; joined_at: Date }[]>()
  );
  return rows.map((row) => ({ user_id: row.user_id, at: row.joined_at, counts: 1, amount: 0 }));
}

/** Money that came in. A pod's payment is its booking, already counted, so it adds only its amount. */
async function payments(ids: readonly Types.ObjectId[], since: Date): Promise<Happened[]> {
  const rows = await askInChunks(ids, (chunk) =>
    PaymentModel.find({ user_id: { $in: chunk }, status: 'SUCCESS', paid_at: { $gte: since } })
      .select('user_id paid_at total target_type')
      .lean<{ user_id: Types.ObjectId; paid_at: Date; total: number; target_type: string }[]>()
  );
  return rows.map((row) => ({ user_id: row.user_id, at: row.paid_at, counts: row.target_type === 'POD' ? 0 : 1, amount: row.total }));
}

async function signUps(ids: readonly Types.ObjectId[], since: Date): Promise<Happened[]> {
  const rows = await askInChunks(ids, (chunk) =>
    UserModel.find({ _id: { $in: chunk }, 'metadata.created_at': { $gte: since } })
      .select('metadata.created_at')
      .lean<{ _id: Types.ObjectId; metadata: { created_at: Date } }[]>()
  );
  return rows.map((row) => ({ user_id: row._id, at: row.metadata.created_at, counts: 1, amount: 0 }));
}

/** What each click led to within `days`; a click that led to nothing is not in it. */
export async function conversionsOf(clickers: readonly Clicker[], days: number): Promise<Map<string, Conversion>> {
  const clicks = await accountClicks(clickers);
  const found = new Map<string, Conversion>();
  if (clicks.length === 0) return found;
  const since = new Date(Math.min(...clicks.map((click) => click.clicked_at.getTime())));
  const ids = [...new Map(clicks.map((click) => [click.user_id.toHexString(), click.user_id])).values()];
  const leadIds = [...new Map(clicks.filter((click) => click.is_lead).map((click) => [click.user_id.toHexString(), click.user_id])).values()];
  const [booked, paid, joined] = await Promise.all([bookings(ids, since), payments(ids, since), signUps(leadIds, since)]);
  const byUser = new Map<string, Happened[]>();
  for (const one of [...booked, ...paid]) byUser.set(String(one.user_id), [...(byUser.get(String(one.user_id)) ?? []), one]);
  const joinedBy = new Map(joined.map((one) => [String(one.user_id), one]));

  for (const click of clicks) {
    const until = click.clicked_at.getTime() + days * DAY_MS;
    const key = click.user_id.toHexString();
    const newAccount = click.is_lead ? joinedBy.get(key) : undefined;
    const mine = [...(byUser.get(key) ?? []), ...(newAccount ? [newAccount] : [])].filter((one) => one.at >= click.clicked_at && one.at.getTime() <= until);
    const conversions = mine.reduce((sum, one) => sum + one.counts, 0);
    if (mine.length === 0) continue;
    found.set(click.row_id.toHexString(), {
      conversions,
      revenue: Math.round(mine.reduce((sum, one) => sum + one.amount, 0) * 100) / 100,
      converted_at: new Date(Math.min(...mine.map((one) => one.at.getTime()))),
    });
  }
  return found;
}

interface ClickedCampaign {
  campaign_id: string;
  unique_click_count: number;
  started_at: Date | null;
  conversions: number;
  revenue: number;
  conversions_at: Date | null;
}

interface ClickedRow extends Conversion {
  campaign_id: string;
  clicked_at: Date | null;
}

/** Where one channel keeps its campaigns and the rows of who clicked. */
export interface ConversionSource<TRow> {
  campaigns: Model<ClickedCampaign>;
  rows: Model<ClickedRow>;
  toClicker(row: TRow): Clicker;
}

const REFRESH_MS = 60 * 60_000;

interface DueCampaign {
  _id: Types.ObjectId;
  campaign_id: string;
}

async function refreshOne<TRow>(source: ConversionSource<TRow>, campaign: DueCampaign, days: number, now: Date): Promise<void> {
  const rows = await source.rows.find({ campaign_id: campaign.campaign_id, clicked_at: { $ne: null } }).lean<TRow[]>();
  const found = await conversionsOf(rows.map(source.toClicker), days);
  if (found.size > 0) {
    await source.rows.bulkWrite([...found].map(([_id, conversion]) => ({ updateOne: { filter: { _id }, update: { $set: conversion } } })));
  }
  const totals = [...found.values()].reduce((sum, one) => ({ conversions: sum.conversions + one.conversions, revenue: sum.revenue + one.revenue }), { conversions: 0, revenue: 0 });
  await source.campaigns.updateOne({ _id: campaign._id }, { $set: { ...totals, conversions_at: now } });
}

/** Re-read what recent campaigns brought in: an hour after the last time, until the window after their last click has passed. */
export async function refreshConversions<TRow>(source: ConversionSource<TRow>, now: Date): Promise<number> {
  const { attribution_days } = await campaignSettings();
  const recent = new Date(now.getTime() - 2 * attribution_days * DAY_MS);
  const due = await source.campaigns
    .find({ unique_click_count: { $gt: 0 }, started_at: { $gte: recent }, $or: [{ conversions_at: null }, { conversions_at: { $lt: new Date(now.getTime() - REFRESH_MS) } }] })
    .sort({ conversions_at: 1 })
    .limit(100)
    .select('campaign_id')
    .lean<DueCampaign[]>();
  for (const campaign of due) {
    try {
      await refreshOne(source, campaign, attribution_days, now);
    } catch (error) {
      logs.server.error('campaigns', 'conversions', { error, campaign_id: campaign.campaign_id });
    }
  }
  return due.length;
}
