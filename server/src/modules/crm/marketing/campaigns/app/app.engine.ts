import crypto from 'node:crypto';
import type { Types } from 'mongoose';
import { writeInbox } from '@modules/engagement/notification/notification.inbox';
import { NotificationModel, type INotification } from '@modules/engagement/notification/notification.model';
import { pushToDevices, tallyPushes, type PushOutcome } from '@modules/engagement/notification/notification.push';
import { promotionalPushOff } from '@modules/content/marketingConsent/pushPreference.service';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { CAMPAIGN_DEVICES, CAMPAIGN_ENGINE, MINUTE_MS, type CampaignDevice } from '../campaign.types';
import { CampaignEventModel } from '../campaignEvent.model';
import { asEngine, deliverOne, finishIfDone, mayGo, prepareLaunched, promoteDue, stillSending, unstick, type Delivery } from '../campaignEngine';
import { cancelMessages } from '../campaignMessages';
import { campaignSettings } from '../campaignSettings.service';
import type { CampaignSettings } from '../campaignSettings.model';
import { AppCampaignModel, type AppCampaignDoc } from './appCampaign.model';
import { AppRecipientModel, type AppRecipientDoc } from './appCampaignRecipient.model';
import { linksOf, said } from './app.content';
import { accountId, endDue, goLive, refreshLive, showLive } from './app.live';
import { planApp, rowOf } from './app.plan';

/**
 * How an app campaign goes out. The shared engine starts it, prepares it and
 * counts it. A popup or a status is then shown (app.live.ts); a notification is
 * sent from here, to a hundred people at a time: one inbox write and one call to
 * the push service instead of a hundred, each person claimed before it leaves.
 */

type Notice = Pick<INotification, 'title' | 'body' | 'image_url' | 'link_url' | 'silent'> & { _id: Types.ObjectId };

/** Write the one notification everybody the campaign reaches is given. */
async function writeNotification(doc: AppCampaignDoc): Promise<void> {
  const { title, body, image_url, silent } = said(doc, 'notification');
  const links = await linksOf(doc);
  const notice = await NotificationModel.findOneAndUpdate(
    { campaign_id: doc.campaign_id },
    {
      $setOnInsert: {
        title,
        body,
        image_url: image_url || null,
        link_url: links[0]?.url ?? null,
        silent,
        scope: doc.audience === 'ALL_USERS' ? 'GLOBAL' : 'AUDIENCE_LIST',
        audience_list_id: doc.audience_list_id,
        devices: doc.devices,
        sent_by: accountId(doc.created_by),
      },
    },
    { upsert: true, new: true }
  )
    .orFail()
    .lean<Notice>();
  await AppCampaignModel.updateOne({ _id: doc._id }, { $set: { 'refs.notification_id': notice._id, links } });
}

const noticeOf = ({ campaign_id }: Pick<AppCampaignDoc, 'campaign_id'>) => NotificationModel.findOne({ campaign_id }).lean<Notice>();

/** What became of it for one person. */
interface Result {
  row: AppRecipientDoc;
  /** Some device of theirs took the push, and which ones that say what they are. */
  reached: boolean;
  took: CampaignDevice[];
  reason: string;
}

interface Handed {
  results: Result[];
  outcomes: PushOutcome[];
}

const REFUSED = 'The push was refused. It is in their inbox.';

function resultOf(row: AppRecipientDoc, outcomes: readonly PushOutcome[]): Result {
  const accepted = outcomes.filter((outcome) => outcome.accepted);
  const reached = accepted.length > 0;
  const took = CAMPAIGN_DEVICES.filter((device) => accepted.some((outcome) => outcome.device === device));
  const refused = !reached && outcomes.some((outcome) => outcome.accepted === false);
  return { row, reached, took, reason: refused ? REFUSED : '' };
}

function byPerson(outcomes: readonly PushOutcome[]): Map<string, PushOutcome[]> {
  const mine = new Map<string, PushOutcome[]>();
  for (const outcome of outcomes) mine.set(outcome.user_id, [...(mine.get(outcome.user_id) ?? []), outcome]);
  return mine;
}

/** Count the pushes on the campaign, and on the notification, where the older screens read them. */
async function countPushes(doc: AppCampaignDoc, notice: Notice, outcomes: readonly PushOutcome[]): Promise<void> {
  if (outcomes.length === 0) return;
  const { delivered, failed } = tallyPushes(outcomes);
  await AppCampaignModel.updateOne({ _id: doc._id }, { $inc: { push_delivered: delivered, push_failed: failed } });
  await NotificationModel.updateOne({ _id: notice._id }, { $inc: { delivered_count: delivered, failed_count: failed } });
}

/** Put it in these people's inboxes and push it to the devices that were chosen, unless they switched promotional push off. Nothing here fails once anybody has been pushed to. */
async function hand(doc: AppCampaignDoc, notice: Notice, rows: readonly AppRecipientDoc[]): Promise<Handed> {
  const userIds = rows.map((row) => String(row.user_id));
  const { campaign_id, devices } = doc;
  // Read again here: somebody may have switched promotional push off since the campaign was planned.
  const off = notice.silent ? new Set<string>() : await promotionalPushOff(userIds);
  const everyDevice = CAMPAIGN_DEVICES.every((device) => devices.includes(device));
  await writeInbox(notice._id, userIds, { campaign_id, ...(everyDevice ? {} : { devices }) });
  const outcomes = notice.silent ? [] : await pushToDevices({ ...notice, campaign_id }, userIds.filter((id) => !off.has(id)), devices);
  const mine = byPerson(outcomes);
  return { results: rows.map((row) => resultOf(row, mine.get(String(row.user_id)) ?? [])), outcomes };
}

/** Every device that took the push, as something that happened. One that never said what it is has no name. */
async function noteTaken(results: readonly Result[], at: Date): Promise<void> {
  const events = results
    .filter(({ reached }) => reached)
    .flatMap(({ row, took }) =>
      (took.length > 0 ? took : ['']).map((platform) => ({
        channel: row.channel,
        campaign_id: row.campaign_id,
        recipient_id: row._id,
        person_type: row.person_type,
        person_id: row.person_id,
        kind: 'DELIVERED' as const,
        source: 'APP' as const,
        at,
        platform,
      }))
    );
  if (events.length > 0) await CampaignEventModel.insertMany(events, { ordered: false });
}

/** Keep the figures. It has gone out by now, so a figure that cannot be kept is logged and fails nobody. */
async function keepFigures(doc: AppCampaignDoc, notice: Notice, { results, outcomes }: Handed, at: Date): Promise<void> {
  try {
    await noteTaken(results, at);
    await countPushes(doc, notice, outcomes);
  } catch (error) {
    logs.server.error('campaigns', 'appFigures', { error, campaign_id: doc.campaign_id });
  }
}

async function settle(results: readonly Result[], at: Date): Promise<void> {
  const ops = results.flatMap(({ row, reached, took, reason }) => [
    { updateOne: { filter: { _id: row._id, status: 'SENDING' as const }, update: { $set: { status: 'SENT' as const, reason_code: '' as const, reason, push_devices: took, sent_at: at } } } },
    // Opened before this was written down, it was already known to have got there.
    ...(reached ? [{ updateOne: { filter: { _id: row._id, delivered_at: null }, update: { $set: { delivered_at: at } } } }] : []),
  ]);
  await AppRecipientModel.bulkWrite(ops, { ordered: false });
}

/** One person on their own: what a batch falls back to. */
async function deliver(doc: AppCampaignDoc, row: AppRecipientDoc): Promise<Delivery> {
  const notice = await noticeOf(doc);
  if (!notice) return { status: 'FAILED', reason: 'Its notification was deleted' };
  const handed = await hand(doc, notice, [row]);
  const at = new Date();
  await keepFigures(doc, notice, handed, at);
  const [{ reached, took, reason }] = handed.results;
  return { status: 'SENT', reason, set: { push_devices: took, ...(reached ? { delivered_at: at } : {}) } };
}

export const appEngine = asEngine<AppCampaignDoc, AppRecipientDoc>({
  channel: 'NOTIFICATION',
  campaigns: AppCampaignModel,
  rows: AppRecipientModel as never,
  perMinute: (settings) => settings.app_per_minute,
  plan: planApp,
  toRow: rowOf,
  beforeFirst: (doc) => (doc.channel === 'NOTIFICATION' ? writeNotification(doc) : goLive(doc)),
  deliver,
});

/** How many people one claim takes: a pause is felt after at most this many. */
const BATCH = 100;

/** The next people, claimed so that no other run can send to them too. */
async function claimRows(campaign_id: string, size: number): Promise<AppRecipientDoc[]> {
  const waiting = await AppRecipientModel.find({ campaign_id, status: 'PENDING' }).sort({ _id: 1 }).limit(size).select('_id').lean<{ _id: Types.ObjectId }[]>();
  if (waiting.length === 0) return [];
  const claim = crypto.randomUUID();
  await AppRecipientModel.updateMany(
    { _id: { $in: waiting.map((row) => row._id) }, status: 'PENDING' },
    { $set: { status: 'SENDING', claim, claimed_at: new Date() }, $inc: { attempts: 1 } }
  );
  return AppRecipientModel.find({ campaign_id, status: 'SENDING', claim }).sort({ _id: 1 }).lean<AppRecipientDoc[]>();
}

async function sendRows(doc: AppCampaignDoc, notice: Notice, rows: readonly AppRecipientDoc[]): Promise<void> {
  let handed: Handed;
  try {
    handed = await hand(doc, notice, rows);
  } catch (error) {
    logs.server.error('campaigns', 'appBatch', { error, campaign_id: doc.campaign_id });
    // Nobody was pushed to yet: each on their own, so whoever cannot be written to does not keep it from the rest.
    await inSequence(rows, (row) => deliverOne(appEngine, doc, row));
    return;
  }
  const at = new Date();
  await settle(handed.results, at);
  await keepFigures(doc, notice, handed, at);
}

/** Somebody deleted the notification itself: there is nothing left to send. */
async function callOff(doc: AppCampaignDoc): Promise<void> {
  await cancelMessages(appEngine, doc.campaign_id);
  await AppCampaignModel.updateOne({ _id: doc._id }, { $set: { error: 'Its notification was deleted' } });
}

/** Hand over the next batches. A pause or a cancel takes effect on the next of them. */
async function sendBatches(doc: AppCampaignDoc, notice: Notice, left: number): Promise<void> {
  if (left <= 0 || !(await stillSending(appEngine, doc))) return;
  const rows = await claimRows(doc.campaign_id, Math.min(BATCH, left));
  if (rows.length === 0) return;
  await sendRows(doc, notice, rows);
  await sendBatches(doc, notice, left - BATCH);
}

async function sendShare(doc: AppCampaignDoc, share: number): Promise<void> {
  const notice = await noticeOf(doc);
  if (!notice) return callOff(doc);
  await sendBatches(doc, notice, share);
  const delivered_count = await AppRecipientModel.countDocuments({ campaign_id: doc.campaign_id, delivered_at: { $ne: null } });
  await AppCampaignModel.updateOne({ _id: doc._id }, { $set: { delivered_count } });
  await finishIfDone(appEngine, doc);
}

async function sendOne(doc: AppCampaignDoc, share: number, settings: CampaignSettings, now: Date): Promise<void> {
  try {
    // One with no push makes no sound, at any hour.
    const quiet = { ...doc, ignore_quiet: doc.ignore_quiet || said(doc, 'notification').silent };
    if (await mayGo(appEngine, quiet, settings, now)) await sendShare(doc, share);
  } catch (error) {
    logs.server.error('campaigns', 'appSend', { error, campaign_id: doc.campaign_id });
  }
}

/** Send a tick's worth of notifications, shared between the campaigns that are going out. */
export async function sendNotifications(tickMs: number, now = new Date()): Promise<void> {
  const settings = await campaignSettings();
  await unstick(appEngine, now);
  const docs = await AppCampaignModel.find({ channel: 'NOTIFICATION', engine: CAMPAIGN_ENGINE, status: 'SENDING', prepared_at: { $ne: null } }).sort({ started_at: 1 }).lean<AppCampaignDoc[]>();
  if (docs.length === 0) return;
  const budget = Math.max(1, Math.round((appEngine.perMinute(settings) * tickMs) / MINUTE_MS));
  const share = Math.max(1, Math.floor(budget / docs.length));
  await inSequence(docs, (doc) => sendOne(doc, share, settings, now));
}

/** One tick: end what has had its time, start what is due, prepare what was launched, show what is live, send a batch. */
export async function runAppEngine(tickMs: number, now: Date): Promise<void> {
  await endDue(now);
  await promoteDue(appEngine, now);
  await prepareLaunched(appEngine);
  await showLive(now);
  await refreshLive(now);
  await sendNotifications(tickMs, now);
}
