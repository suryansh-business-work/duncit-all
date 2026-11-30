import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { recordEvent } from '../campaignEvent.service';
import type { AppChannel, CampaignEventKind } from '../campaign.types';
import { AppCampaignModel, type AppCampaignDoc } from './appCampaign.model';
import { AppRecipientModel, type AppRecipientDoc } from './appCampaignRecipient.model';
import { linkTyped } from './app.content';
import type { Viewer } from './app.viewer';

/**
 * What a member did with an app campaign. Newer apps report it themselves; the
 * calls older ones already make — reading a notification, closing a popup,
 * watching a status — say as much as they can.
 *
 * All of it is written inside the member's own request, so it goes through the
 * raw collections: somebody opening a notification is not an edit a table's
 * change log is for.
 */

export const REPORTED_KINDS = ['VIEWED', 'CLICKED', 'DISMISSED'] as const;
export type ReportedKind = (typeof REPORTED_KINDS)[number];

export interface AppEventInput {
  channel: AppChannel;
  campaign_id: string;
  kind: ReportedKind;
  url?: string | null;
}

/** A slide drawn twice, or a report sent again, is one look. */
const SAME_LOOK_MS = 30_000;

type Stamp = 'delivered_at' | 'opened_at' | 'clicked_at' | 'dismissed_at';

const bump = (campaign_id: string, counts: Record<string, number>) => AppCampaignModel.collection.updateOne({ campaign_id }, { $inc: counts });

/** The first time of something, stamped once; true when this was it. */
async function firstTime(row: AppRecipientDoc, field: Stamp, at: Date): Promise<boolean> {
  const { modifiedCount } = await AppRecipientModel.collection.updateOne({ _id: row._id, [field]: null }, { $set: { [field]: at } });
  return modifiedCount > 0;
}

/** A member's own row in a campaign that reached them. */
export const rowFor = (campaign_id: string, user_id: string): Promise<AppRecipientDoc | null> =>
  AppRecipientModel.findOne({ campaign_id, slot: user_id, status: { $in: ['SENDING', 'SENT'] } }).lean<AppRecipientDoc>().exec();

const happened = (row: AppRecipientDoc, kind: CampaignEventKind, { device }: Viewer, at: Date, link?: { index: number; url: string }) =>
  recordEvent({
    channel: row.channel,
    campaign_id: row.campaign_id,
    recipient: row,
    kind,
    source: 'APP',
    at,
    platform: device ?? '',
    link_index: link?.index ?? null,
    url: link?.url ?? '',
  });

/** It got to a device of theirs: their app was handed it. Once per person. */
export async function noteHanded(row: AppRecipientDoc, viewer: Viewer, at = new Date()): Promise<void> {
  if (!(await firstTime(row, 'delivered_at', at))) return;
  await bump(row.campaign_id, { delivered_count: 1 });
  await happened(row, 'DELIVERED', viewer, at);
}

/** Seen for the first time. Nobody sees what did not reach them, so that is stamped with it. */
async function stampSeen(row: AppRecipientDoc, at: Date): Promise<void> {
  const reached = await firstTime(row, 'delivered_at', at);
  const seen = await firstTime(row, 'opened_at', at);
  if (reached || seen) await bump(row.campaign_id, { delivered_count: Number(reached), opened_count: Number(seen) });
}

/** They looked at it: a notification is opened, a popup or a slide is viewed. */
export async function noteSeen(row: AppRecipientDoc, viewer: Viewer, at = new Date()): Promise<void> {
  const { modifiedCount } = await AppRecipientModel.collection.updateOne(
    { _id: row._id, $or: [{ last_opened_at: null }, { last_opened_at: { $lt: new Date(at.getTime() - SAME_LOOK_MS) } }] },
    { $set: { last_opened_at: at }, $inc: { open_count: 1 } }
  );
  if (modifiedCount === 0) return;
  await stampSeen(row, at);
  await bump(row.campaign_id, { open_count: 1 });
  await happened(row, row.channel === 'NOTIFICATION' ? 'OPENED' : 'VIEWED', viewer, at);
}

/** They followed its link. A tap with no look before it is a look too. */
export async function noteClicked(row: AppRecipientDoc, url: string, viewer: Viewer, at = new Date()): Promise<void> {
  await stampSeen(row, at);
  const first = await firstTime(row, 'clicked_at', at);
  await AppRecipientModel.collection.updateOne({ _id: row._id }, { $set: { last_clicked_at: at }, $inc: { click_count: 1 } });
  await bump(row.campaign_id, { click_count: 1, unique_click_count: Number(first) });
  // Every app campaign has one link.
  await happened(row, 'CLICKED', viewer, at, { index: 0, url });
}

/** They closed it. Following its link closes a popup too, and that is not turning it away. */
export async function noteDismissed(row: AppRecipientDoc, viewer: Viewer, at = new Date()): Promise<void> {
  if (!row.opened_at) await noteSeen(row, viewer, at);
  const { modifiedCount } = await AppRecipientModel.collection.updateOne({ _id: row._id, dismissed_at: null, clicked_at: null }, { $set: { dismissed_at: at } });
  if (modifiedCount === 0) return;
  await bump(row.campaign_id, { dismissed_count: 1 });
  await happened(row, 'DISMISSED', viewer, at);
}

type Reported = Pick<AppCampaignDoc, 'channel' | 'content' | 'links'>;

/** The link a report is about: the one it names, or the campaign's own when it names none. Null when it has no such link. */
function reportedLink(campaign: Reported, url: string | null | undefined): string | null {
  const link = campaign.links[0]?.url;
  if (!link) return null;
  return !url || url === link || url === linkTyped(campaign) ? link : null;
}

async function noteFollowed(row: AppRecipientDoc, campaign: Reported, url: string | null | undefined, viewer: Viewer): Promise<boolean> {
  const link = reportedLink(campaign, url);
  if (link) await noteClicked(row, link, viewer);
  if (link || url) return Boolean(link);
  // A push with no link was tapped: it was opened, and there was nothing to follow.
  await noteSeen(row, viewer);
  return true;
}

async function noteReported(row: AppRecipientDoc, campaign: Reported, { kind, url }: AppEventInput, viewer: Viewer): Promise<boolean> {
  if (kind === 'CLICKED') return noteFollowed(row, campaign, url, viewer);
  await (kind === 'VIEWED' ? noteSeen(row, viewer) : noteDismissed(row, viewer));
  return true;
}

/** What a member's app says they did. False when it is not their campaign or not its link, which is nobody's mistake to see. */
export async function recordAppEvent(input: AppEventInput, viewer: Viewer): Promise<boolean> {
  const campaign = await AppCampaignModel.findOne({ campaign_id: input.campaign_id, channel: input.channel }).select('channel content links').lean<Reported>();
  const row = campaign ? await rowFor(input.campaign_id, viewer.user_id) : null;
  return campaign && row ? noteReported(row, campaign, input, viewer) : false;
}

/** Note something beside what the member asked for: theirs must not fail because this did. */
async function beside(campaignId: string, viewer: Viewer, note: (row: AppRecipientDoc, viewer: Viewer) => Promise<void>): Promise<void> {
  try {
    const row = await rowFor(campaignId, viewer.user_id);
    if (row) await note(row, viewer);
  } catch (error) {
    logs.server.error('campaigns', 'appTracking', { error, campaign_id: campaignId });
  }
}

/** These campaigns' notifications were read. */
export async function noteNotificationsOpened(campaignIds: readonly string[], viewer: Viewer): Promise<void> {
  await inSequence(campaignIds, (id) => beside(id, viewer, noteSeen));
}

/** A campaign's popup was closed. */
export const notePopupClosed = (campaignId: string, viewer: Viewer): Promise<void> => beside(campaignId, viewer, noteDismissed);

/** A campaign's status was watched. */
export const noteStatusWatched = (campaignId: string, viewer: Viewer): Promise<void> => beside(campaignId, viewer, noteSeen);

/** A campaign's popup or status was handed to a member's app. */
export const noteShown = (row: AppRecipientDoc, viewer: Viewer): Promise<void> =>
  noteHanded(row, viewer).catch((error) => logs.server.error('campaigns', 'appTracking', { error, campaign_id: row.campaign_id }));
