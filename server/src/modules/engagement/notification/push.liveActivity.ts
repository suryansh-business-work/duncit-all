/**
 * The iPhone's ticking countdown: a Live Activity on the lock screen and in the
 * Dynamic Island, started, refreshed and ended straight through APNs. Only a
 * build that reported a push-to-start token (iOS 17.2 and later, built with the
 * widget) gets one; every other iPhone keeps the notification whose text names
 * the deadline.
 */
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import { logs } from '@observability/log';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { LiveActivityModel, type ILiveActivity } from './liveActivity.model';
import { ExpoPushTokenModel } from './notification.model';
import { appFilterOf } from './notification.push';
import { apnsConnector, type ApnsConnection } from './push.apns';
import type { DevicePhone } from './push.note';

/** The Swift type the app and its widget both declare (modules/request-countdown). */
const ATTRIBUTES_TYPE = 'CountdownAttributes';
/** iOS ends a Live Activity after eight hours; after that a new one is started. */
const LIFETIME_MS = 8 * 3_600_000;
const PARALLEL = 100;
/** Far above any APNs token; only keeps a junk value out of the database. */
const TOKEN_LIMIT = 400;

type Shown = Pick<ILiveActivity, 'title' | 'body' | 'until' | 'urgent_at'>;

export interface LiveCard extends Shown {
  key: string;
  /** In-app path a tap on the card opens. */
  link: string;
}

interface LivePhone extends DevicePhone {
  user_id: Types.ObjectId;
  device_token: string;
  live_start_token: string;
}

/** A phone that was given a new card. */
export interface CardedPhone {
  token: string;
  user_id: string;
}

type Row = Pick<ILiveActivity, '_id' | 'device_token' | 'app' | 'token' | 'title' | 'body' | 'until' | 'urgent_at'>;

const seconds = (ms: number) => Math.floor(ms / 1000);

const stateOf = ({ title, body, until, urgent_at }: Shown) => ({
  title,
  body,
  until: until.getTime(),
  urgentAt: urgent_at?.getTime() ?? 0,
});

/** When iOS redraws the card by itself: as it turns red, else as it runs out. */
const staleDate = ({ until, urgent_at }: Shown, now: number) =>
  seconds(urgent_at && urgent_at.getTime() > now ? urgent_at.getTime() : until.getTime());

const payloadOf = (event: 'start' | 'update' | 'end', shown: Shown, extra: Record<string, unknown>) =>
  JSON.stringify({ aps: { timestamp: seconds(Date.now()), event, 'content-state': stateOf(shown), ...extra } });

/** A new card on one phone. False when Apple did not take it. */
async function start(apns: ApnsConnection, phone: LivePhone, card: LiveCard, now: Date): Promise<boolean> {
  const ticket = randomUUID();
  const where = { device_token: phone.device_token, key: card.key };
  const { title, body, until, urgent_at } = card;
  // Written first: the phone can report the card's token before Apple has answered us.
  const row = {
    user_id: phone.user_id,
    app: phone.app ?? null,
    ticket,
    token: null,
    title,
    body,
    until,
    urgent_at: urgent_at ?? null,
    closed: false,
    started_at: now,
  };
  await LiveActivityModel.updateOne(where, { $set: row }, { upsert: true });
  const result = await apns.send({
    token: phone.live_start_token,
    app: phone.app,
    type: 'liveactivity',
    payload: payloadOf('start', card, {
      'attributes-type': ATTRIBUTES_TYPE,
      attributes: { key: card.key, link: card.link, ticket, sentAt: now.getTime() },
      // iOS 18 hands the app the card's own token only when asked for it.
      'input-push-token': 1,
      alert: { title, body, sound: 'default' },
      'stale-date': staleDate(card, now.getTime()),
    }),
  });
  if (result === 'ok') return true;
  await LiveActivityModel.deleteOne({ ...where, ticket });
  if (result === 'gone') {
    await ExpoPushTokenModel.updateOne({ token: phone.token }, { $set: { live_start_token: null } });
  }
  return false;
}

/** The card is already up: its words and deadline change in place, without a sound. */
async function refresh(apns: ApnsConnection, row: Row, card: LiveCard, now: Date): Promise<void> {
  const { title, body, until, urgent_at } = card;
  await LiveActivityModel.updateOne({ _id: row._id }, { $set: { title, body, until, urgent_at: urgent_at ?? null } });
  if (!row.token) return;
  const payload = payloadOf('update', card, { 'stale-date': staleDate(card, now.getTime()) });
  const result = await apns.send({ token: row.token, app: row.app, type: 'liveactivity', payload });
  // A card the phone no longer has: the next push starts a new one.
  if (result === 'gone') await LiveActivityModel.deleteOne({ _id: row._id });
}

/** Runs the work for each item over one connection to Apple. */
async function overApns<T>(
  connect: () => ApnsConnection,
  items: readonly T[],
  work: (apns: ApnsConnection, item: T) => Promise<unknown>
): Promise<void> {
  const apns = connect();
  try {
    await inSequence(chunks(items, PARALLEL), (chunk) => Promise.all(chunk.map((item) => work(apns, item))));
  } finally {
    apns.close();
  }
}

const asIds = (userIds: readonly string[]) => userIds.map((id) => new Types.ObjectId(id));

/** These people's iPhones that can be given a card, optionally one app's. */
const livePhonesOf = (userIds: readonly string[], app?: AppBuildApp | null) =>
  ExpoPushTokenModel.find({
    user_id: { $in: asIds(userIds) },
    platform: { $in: ['IOS', 'ios'] },
    live_start_token: { $ne: null },
    device_token: { $ne: null },
    ...(app ? { app: appFilterOf(app) } : {}),
  }).lean<LivePhone[]>();

/**
 * Puts the countdown card on every iPhone of these people that can show one.
 * Answers with the phones that got a NEW card, which therefore need no separate
 * notification; a card already up is only refreshed, so that phone still gets
 * one. Never throws: a phone not in the answer gets the ordinary notification.
 */
export async function startLiveActivities(
  card: LiveCard,
  userIds: readonly string[],
  app?: AppBuildApp | null
): Promise<CardedPhone[]> {
  const carded: CardedPhone[] = [];
  try {
    const mine = await livePhonesOf(userIds, app);
    const connect = mine.length > 0 ? await apnsConnector() : null;
    if (!connect) return carded;
    const now = new Date();
    const standing = await LiveActivityModel.find({
      key: card.key,
      device_token: { $in: mine.map((phone) => phone.device_token) },
      closed: false,
      started_at: { $gt: new Date(now.getTime() - LIFETIME_MS) },
    }).lean<Row[]>();
    const byDevice = new Map(standing.map((row) => [row.device_token, row]));
    await overApns(connect, mine, async (apns, phone) => {
      const up = byDevice.get(phone.device_token);
      if (up) await refresh(apns, up, card, now);
      else if (await start(apns, phone, card, now)) carded.push({ token: phone.token, user_id: String(phone.user_id) });
    });
  } catch (error) {
    logs.server.error('notification', 'liveActivityStart', { error, key: card.key });
  }
  return carded;
}

/** Ends these cards on their phones, removing them from the lock screen at once. */
async function sendEnd(rows: readonly Row[]): Promise<void> {
  const connect = rows.length > 0 ? await apnsConnector() : null;
  if (!connect) return;
  await overApns(connect, rows, (apns, row) =>
    apns.send({
      token: row.token as string,
      app: row.app,
      type: 'liveactivity',
      payload: payloadOf('end', row, { 'dismissal-date': seconds(Date.now()) - 1 }),
    })
  );
}

/** Closes the matching cards and ends those whose token is known. Never throws. */
async function endWhere(filter: Record<string, unknown>): Promise<void> {
  try {
    const rows = await LiveActivityModel.find({ ...filter, closed: false }).lean<Row[]>();
    if (rows.length === 0) return;
    await LiveActivityModel.updateMany({ _id: { $in: rows.map((row) => row._id) } }, { $set: { closed: true } });
    await sendEnd(rows.filter((row) => row.token));
  } catch (error) {
    logs.server.error('notification', 'liveActivityEnd', { error });
  }
}

export const endLiveActivitiesOf = (key: string, userIds: readonly string[]) =>
  endWhere({ key, user_id: { $in: asIds(userIds) } });

export const endExpiredLiveActivities = (now = new Date()) => endWhere({ until: { $lte: now } });

/**
 * A phone reporting its card's own token, which is what lets the card be
 * changed and ended from here. The ticket is the only proof: it reached that
 * phone inside the card and nowhere else. False when there is no such card, or
 * it should already be gone — it is then ended straight away.
 */
export async function registerLiveActivity(ticket: string, activityToken: string): Promise<boolean> {
  const token = activityToken.trim();
  if (!ticket || !token || token.length > TOKEN_LIMIT) return false;
  const row = await LiveActivityModel.findOneAndUpdate({ ticket }, { $set: { token } }, { new: true }).lean<
    (Row & Pick<ILiveActivity, 'closed'>) | null
  >();
  if (!row) return false;
  if (!row.closed && row.until.getTime() > Date.now()) return true;
  await sendEnd([row]);
  return false;
}
