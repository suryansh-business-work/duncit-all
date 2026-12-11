import webpush from 'web-push';
import { Types } from 'mongoose';
import type { UserPlatform } from '@modules/access/user/user.activity';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { outboundFetch } from '@utils/outboundFetch';
import { logs } from '@observability/log';
import {
  ExpoPushTokenModel,
  PushKeyModel,
  PushSubscriptionModel,
  type INotification,
  type IPushSubscription,
} from './notification.model';

/**
 * Getting a message onto people's devices: browsers by web push, phones through
 * Expo. Every device answers for itself, so whoever asked can say who was
 * reached and on what, and not only how many.
 */

let vapidReady = false;

/** What a push needs: a stored notification, or a push-only message such as a
 * new chat line (its `_id` is then whatever identifies the message). */
export type PushMessage = Pick<INotification, 'title' | 'body' | 'image_url' | 'link_url'> & {
  _id: unknown;
  /** Pushes sharing a tag replace each other on the device (one per chat room). */
  tag?: string;
  /** The campaign it belongs to. It travels beside the link and never in it: an older app has to be able to open the link. */
  campaign_id?: string | null;
};

/** One push to one device. `accepted` is null when the push service said nothing about it. */
export interface PushOutcome {
  user_id: string;
  /** Null for a phone that registered without saying which kind it is. */
  device: UserPlatform | null;
  accepted: boolean | null;
}

/**
 * How Expo groups a tagged push on the device: Android `tag` replaces the
 * room's last notification, iOS `threadId` groups them under the room, and
 * `collapseId` (FCM collapse_key / apns-collapse-id) coalesces pushes still in
 * transit and, on iOS, replaces the shown one. Untagged pushes stack as before.
 */
export function expoGrouping(tag: string | undefined | null) {
  if (!tag) return {};
  return { tag, threadId: tag, collapseId: tag };
}

export async function ensureVapid(): Promise<void> {
  if (vapidReady) return;
  let key = await PushKeyModel.findOne({ key: 'default' });
  if (!key) {
    const { publicKey, privateKey } = webpush.generateVAPIDKeys();
    key = await PushKeyModel.create({
      key: 'default',
      publicKey,
      privateKey,
      subject: process.env.VAPID_SUBJECT || 'mailto:admin@duncit.app',
    });
    logs.server.info('notification', 'ensureVapid', {
      msg: 'Generated new VAPID keys',
    });
  }
  webpush.setVapidDetails(key.subject, key.publicKey, key.privateKey);
  vapidReady = true;
}

const asIds = (userIds: readonly string[]): Types.ObjectId[] => userIds.map((id) => new Types.ObjectId(id));

const browserPayload = (message: PushMessage): string =>
  JSON.stringify({
    id: String(message._id),
    title: message.title,
    body: message.body,
    image: message.image_url ?? undefined,
    link: message.link_url ?? '/',
    tag: message.tag,
    campaign_id: message.campaign_id ?? undefined,
  });

/** A device that is gone for good is not tried again. Failing to forget one must not undo the pushes that were sent. */
async function forget(device: () => PromiseLike<unknown>): Promise<void> {
  try {
    await device();
  } catch (error) {
    logs.server.warn('notification', 'forgetDevice', { error });
  }
}

const GONE = new Set<unknown>([404, 410]);

async function sendToBrowser(sub: IPushSubscription, payload: string): Promise<boolean> {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
    return true;
  } catch (error) {
    if (GONE.has((error as { statusCode?: number } | null)?.statusCode)) {
      await forget(() => PushSubscriptionModel.deleteOne({ _id: sub._id }));
    }
    return false;
  }
}

const browsersOf = (userIds: readonly string[]) => PushSubscriptionModel.find({ user_id: { $in: asIds(userIds) } }).exec();

function sendToBrowsers(message: PushMessage, subs: readonly IPushSubscription[]): Promise<PushOutcome[]> {
  const payload = browserPayload(message);
  return Promise.all(
    subs.map(async (sub) => ({
      user_id: String(sub.user_id),
      device: 'WEB' as const,
      accepted: await sendToBrowser(sub, payload),
    }))
  );
}

/** Push to every browser these people subscribed with. */
export const pushToBrowsers = async (message: PushMessage, userIds: readonly string[]): Promise<PushOutcome[]> =>
  sendToBrowsers(message, await browsersOf(userIds));

interface ExpoMessage {
  to: string;
  sound: string;
  title: string;
  body: string;
  data: { id: string; link: string; tag: string | null; campaign_id?: string };
}

interface ExpoReceipt {
  status?: string;
  details?: { error?: string };
}

function receiptsOf(answer: unknown): (ExpoReceipt | null)[] {
  const data = (answer as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? data : [];
}

/** Whether one push was taken. A token Expo reports as no longer registered is dropped. */
async function readReceipt(receipt: ExpoReceipt | null, message: ExpoMessage): Promise<boolean> {
  if (receipt?.status === 'ok') return true;
  if (receipt?.details?.error === 'DeviceNotRegistered') {
    await forget(() => ExpoPushTokenModel.deleteOne({ token: message.to }));
  }
  return false;
}

/** POST one chunk (≤100) of Expo messages and read what became of each. */
async function sendExpoChunk(chunk: readonly ExpoMessage[]): Promise<(boolean | null)[]> {
  try {
    // Through outboundFetch like every other outbound call: a handshake that
    // never landed is retried once (nothing was delivered, so no push is sent
    // twice), and what does fail says "Expo push did not respond in time"
    // rather than undici's bare "fetch failed".
    const res = await outboundFetch('Expo push', 'https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(chunk),
    });
    const receipts = receiptsOf(await res.json().catch(() => ({})));
    return await Promise.all(
      chunk.map(async (message, index) => (index < receipts.length ? await readReceipt(receipts[index], message) : null))
    );
  } catch (error) {
    logs.server.error('notification', 'sendExpoChunk', {
      error,
      msg: 'expo push failed',
      chunk_size: chunk.length,
    });
    return chunk.map(() => false);
  }
}

interface PhoneRow {
  user_id: Types.ObjectId;
  token: string;
  platform?: string | null;
}

const PHONES = ['ANDROID', 'IOS'] as const;

const phoneOf = ({ platform }: PhoneRow): UserPlatform | null =>
  PHONES.find((phone) => phone === (platform ?? '').toUpperCase()) ?? null;

const toExpoMessage = (message: PushMessage, token: string): ExpoMessage => ({
  to: token,
  sound: 'default',
  title: message.title,
  body: message.body,
  data: {
    id: String(message._id),
    link: message.link_url ?? '/',
    tag: message.tag ?? null,
    ...(message.campaign_id ? { campaign_id: message.campaign_id } : {}),
  },
  ...expoGrouping(message.tag),
});

const EXPO_CHUNK = 100;

const phonesOf = (userIds: readonly string[]) => ExpoPushTokenModel.find({ user_id: { $in: asIds(userIds) } }).lean<PhoneRow[]>();

async function sendToPhones(message: PushMessage, phones: readonly PhoneRow[]): Promise<PushOutcome[]> {
  const outcomes = await inSequence(chunks(phones, EXPO_CHUNK), async (chunk) => {
    const accepted = await sendExpoChunk(chunk.map((row) => toExpoMessage(message, row.token)));
    return chunk.map((row, index) => ({ user_id: String(row.user_id), device: phoneOf(row), accepted: accepted[index] }));
  });
  return outcomes.flat();
}

/** Push to every phone these people registered. */
export const pushToPhones = async (message: PushMessage, userIds: readonly string[]): Promise<PushOutcome[]> =>
  sendToPhones(message, await phonesOf(userIds));

/**
 * Push to the phones these people registered for ONE app on ONE platform: a
 * notice about Venue Studio never lands in the member app. A token registered
 * before tokens were stamped with their app is the member app's, the only app
 * that registered then.
 */
export async function pushToAppPhones(
  message: PushMessage,
  userIds: readonly string[],
  app: AppBuildApp,
  platform: 'ANDROID' | 'IOS'
): Promise<PushOutcome[]> {
  const phones = await ExpoPushTokenModel.find({
    user_id: { $in: asIds(userIds) },
    app: app === 'DUNCIT' ? { $in: [null, 'DUNCIT'] } : app,
    platform: { $in: [platform, platform.toLowerCase()] },
  }).lean<PhoneRow[]>();
  return sendToPhones(message, phones);
}

/** Whether a phone is one of the chosen devices. One that never said which kind it is counts only when both kinds are. */
function isChosen(phone: PhoneRow, devices: readonly UserPlatform[]): boolean {
  const kind = phoneOf(phone);
  return kind ? devices.includes(kind) : PHONES.every((one) => devices.includes(one));
}

/**
 * Push to the chosen devices only. Everything is read before the first push
 * leaves, so a read that fails fails with nobody pushed to.
 */
export async function pushToDevices(
  message: PushMessage,
  userIds: readonly string[],
  devices: readonly UserPlatform[]
): Promise<PushOutcome[]> {
  const [browsers, phones] = await Promise.all([devices.includes('WEB') ? browsersOf(userIds) : [], phonesOf(userIds)]);
  const chosen = phones.filter((phone) => isChosen(phone, devices));
  if (browsers.length > 0) await ensureVapid();
  return [...(await sendToBrowsers(message, browsers)), ...(await sendToPhones(message, chosen))];
}

/** How many devices took it and how many refused; one nobody answered for is neither. */
export const tallyPushes = (outcomes: readonly PushOutcome[]) => ({
  delivered: outcomes.filter((outcome) => outcome.accepted === true).length,
  failed: outcomes.filter((outcome) => outcome.accepted === false).length,
});
