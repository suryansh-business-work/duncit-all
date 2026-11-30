import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { AppPopupModel } from '@modules/engagement/appPopup/appPopup.model';
import { OfficialStatusModel } from '@modules/engagement/officialStatus/officialStatus.model';
import { campaignSettings } from '../campaignSettings.service';
import { DAY_MS, MINUTE_MS } from '../campaign.types';
import { AppCampaignModel, type AppCampaignDoc } from './appCampaign.model';
import { AppRecipientModel } from './appCampaignRecipient.model';
import { linksOf, said } from './app.content';
import { planApp, rowOf } from './app.plan';

/**
 * A popup or a status while it is shown. Going live only flips the campaign's
 * state; what the apps read is written by the step after it, which a restart
 * simply does again. What is written carries the campaign's id, and app.gate.ts
 * decides who it is shown to.
 */

/** A popup's window has to close at some moment: one that runs until somebody ends it closes at the last there is. */
const NEVER = new Date('9999-12-31T23:59:59.999Z');

/** The account behind a stored id, when it is one. */
export const accountId = (id: string | null): Types.ObjectId | null => (id && Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null);

/** When it stops: at the moment that was picked, when somebody ends it, or after the settings' number of days from now. */
async function endOf({ ends_at, open_ended }: AppCampaignDoc, now: Date): Promise<Date | null> {
  if (ends_at || open_ended) return ends_at;
  return new Date(now.getTime() + (await campaignSettings()).popup_days * DAY_MS);
}

/** Its audience is ready: from here on it is shown. */
export async function goLive(doc: AppCampaignDoc, now = new Date()): Promise<void> {
  const ends_at = await endOf(doc, now);
  if (ends_at && ends_at <= now) throw new Error('It was due to end before it started');
  await AppCampaignModel.updateOne({ _id: doc._id, status: 'SENDING' }, { $set: { status: 'LIVE', prepared_at: now, refreshed_at: now, ends_at } });
}

function writePopup(doc: AppCampaignDoc, url: string, now: Date) {
  const { image_url, cta_label, close_button_enabled } = said(doc, 'popup');
  return AppPopupModel.findOneAndUpdate(
    { campaign_id: doc.campaign_id },
    {
      $setOnInsert: {
        name: doc.name,
        image_url,
        cta_label,
        cta_url: url,
        close_button_enabled,
        start_at: now,
        end_at: doc.ends_at ?? NEVER,
        enabled: true,
        platform: 'BOTH',
        // The gate decides who sees it. Read without one, it still never goes past its list.
        audience_type: doc.audience,
        audience_list_id: doc.audience_list_id,
        devices: doc.devices,
        created_by: accountId(doc.created_by),
      },
    },
    { upsert: true, new: true }
  ).orFail();
}

function writeStatus(doc: AppCampaignDoc, url: string) {
  const { media_url, media_type, caption } = said(doc, 'status');
  return OfficialStatusModel.findOneAndUpdate(
    { campaign_id: doc.campaign_id },
    {
      $setOnInsert: {
        title: doc.name,
        media_url,
        media_type,
        caption,
        link_url: url,
        // The gate decides who sees it. Read without one, no city is nobody.
        scope: 'LOCATION',
        location_ids: [],
        expires_at: doc.ends_at,
        is_active: true,
        devices: doc.devices,
        created_by: accountId(doc.created_by),
      },
    },
    { upsert: true, new: true }
  ).orFail();
}

/** Switch off what the apps were given. */
const hide = (campaign_id: string) =>
  Promise.all([AppPopupModel.updateOne({ campaign_id }, { $set: { enabled: false } }), OfficialStatusModel.updateOne({ campaign_id }, { $set: { is_active: false } })]);

/** Write down what the apps show for a campaign that just went live. */
async function show(doc: AppCampaignDoc, now: Date): Promise<void> {
  const links = await linksOf(doc);
  const url = links[0]?.url ?? '';
  const ref = doc.channel === 'POPUP' ? { 'refs.popup_id': (await writePopup(doc, url, now))._id } : { 'refs.status_id': (await writeStatus(doc, url))._id };
  await AppRecipientModel.updateMany({ campaign_id: doc.campaign_id, status: 'PENDING' }, { $set: { status: 'SENT', sent_at: now } });
  const sent_count = await AppRecipientModel.countDocuments({ campaign_id: doc.campaign_id, status: 'SENT' });
  const { matchedCount } = await AppCampaignModel.updateOne({ _id: doc._id, status: 'LIVE' }, { $set: { ...ref, links, sent_count } });
  // Ended while it was being written down.
  if (matchedCount === 0) await hide(doc.campaign_id);
}

const NOT_SHOWN_YET = { status: 'LIVE', 'refs.popup_id': null, 'refs.status_id': null };

/** Do something to each campaign; one that cannot be done is logged and the others go on. */
async function each(docs: readonly AppCampaignDoc[], operation: string, run: (doc: AppCampaignDoc) => Promise<unknown>): Promise<void> {
  await inSequence(docs, async (doc) => {
    try {
      await run(doc);
    } catch (error) {
      logs.server.error('campaigns', operation, { error, campaign_id: doc.campaign_id });
    }
  });
}

/** Show whatever went live and is not shown yet. */
export async function showLive(now: Date): Promise<void> {
  await each(await AppCampaignModel.find(NOT_SHOWN_YET).lean<AppCampaignDoc[]>(), 'appShow', (doc) => show(doc, now));
}

/** Stop showing a live campaign. False when it was not being shown. */
export async function endLive(campaignId: string, now = new Date()): Promise<boolean> {
  const { modifiedCount } = await AppCampaignModel.updateOne({ campaign_id: campaignId, status: 'LIVE' }, { $set: { status: 'ENDED', sent_at: now } });
  if (modifiedCount === 0) return false;
  await hide(campaignId);
  return true;
}

/** End whatever has had its time. */
export async function endDue(now: Date): Promise<void> {
  const due = await AppCampaignModel.find({ status: 'LIVE', ends_at: { $ne: null, $lte: now } }).lean<AppCampaignDoc[]>();
  await each(due, 'appEnd', (doc) => endLive(doc.campaign_id, now));
}

/** How long a live campaign's list of leads goes between being looked through. */
const REFRESH_MS = 10 * MINUTE_MS;

/**
 * Whoever a live campaign's list of leads came to match since, as rows. A lead
 * becomes somebody it can be shown to when it joins the list, or when it gets an
 * account; neither is seen from the app it opens, so the list is read again.
 */
async function takeNewLeads(doc: AppCampaignDoc, now: Date): Promise<void> {
  const [plan, known] = await Promise.all([
    planApp(doc),
    AppRecipientModel.distinct('slot', { campaign_id: doc.campaign_id, status: 'SENT' }),
  ]);
  const held = new Set<string>(known);
  const joined = plan.send.filter((planned) => !held.has(planned.address));
  if (joined.length > 0) {
    await AppRecipientModel.bulkWrite(
      joined.map((planned) => ({
        updateOne: {
          filter: { campaign_id: doc.campaign_id, slot: planned.address },
          update: { $setOnInsert: { ...rowOf(doc, planned), campaign_id: doc.campaign_id, slot: planned.address, status: 'SENT' as const, sent_at: now } },
          upsert: true,
        },
      })),
      { ordered: false }
    );
    // They were left out when it was prepared, and are not any more.
    await AppRecipientModel.deleteMany({ campaign_id: doc.campaign_id, status: 'SKIPPED', person_id: { $in: joined.map(({ person }) => person.id) } });
  }
  const [sent_count, skipped_count] = await Promise.all(
    ['SENT', 'SKIPPED'].map((status) => AppRecipientModel.countDocuments({ campaign_id: doc.campaign_id, status }))
  );
  const reach = { recipient_count: sent_count, 'check.reachable': sent_count, 'check.total': sent_count + skipped_count };
  await AppCampaignModel.updateOne({ _id: doc._id }, { $set: { sent_count, skipped_count, ...reach, refreshed_at: now } });
}

/** Look through the lists of leads that live campaigns go on gaining people from. */
export async function refreshLive(now: Date): Promise<void> {
  const due = await AppCampaignModel.find({
    status: 'LIVE',
    'audience_snapshot.kind': 'CRM',
    'audience_snapshot.mode': { $ne: 'FIXED' },
    refreshed_at: { $lt: new Date(now.getTime() - REFRESH_MS) },
  }).lean<AppCampaignDoc[]>();
  await each(due, 'appRefresh', (doc) => takeNewLeads(doc, now));
}
