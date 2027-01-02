/**
 * A push that counts down to a deadline — a booking request running out, an
 * offer about to expire. One shape for every feature that needs it:
 *
 *   - every build shows the title and body, so the body names the deadline in words;
 *   - Android builds with the countdown module draw a live H:MM:SS timer beside
 *     them, yellow, then red from `urgentAt`, and drop the notification at the
 *     deadline;
 *   - iPhones on iOS 17.2 or later with the widget get the same ticking timer as
 *     a Live Activity on the lock screen and in the Dynamic Island, in place of
 *     the first notification;
 *   - a second push under the same `key` replaces the first on the device, and
 *     `pushCountdownCancel(key, userIds)` takes it down early.
 *
 * It sends only: no inbox row, no preference check, and no record of what was
 * already sent — whoever calls it decides that it is sent once.
 */
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import {
  ensureVapid,
  pushCountdownCancel as cancelAndroidCountdown,
  pushToAppPhones,
  pushToBrowsers,
  pushToPhones,
  type PushMessage,
  type PushOutcome,
} from './notification.push';
import { endLiveActivitiesOf, startLiveActivities } from './push.liveActivity';

export { endExpiredLiveActivities } from './push.liveActivity';

export interface CountdownNotice {
  /** Names the thing counting down, e.g. `venue-request:<slotId>`. The device keeps one per key. */
  key: string;
  title: string;
  body: string;
  /** In-app path the tap opens; the app's home when left out. */
  linkUrl?: string | null;
  deadline: Date;
  /** The timer turns red from here; left out, it stays yellow to the end. */
  urgentAt?: Date | null;
  imageUrl?: string | null;
  /** Only this app's phones (a consumer offer never lands in a studio app); left out, every app they use. */
  app?: AppBuildApp | null;
}

const messageOf = (notice: CountdownNotice): PushMessage => ({
  _id: notice.key,
  tag: notice.key,
  title: notice.title,
  body: notice.body,
  link_url: notice.linkUrl,
  image_url: notice.imageUrl,
  urgent: true,
  data: {
    countdown_until: notice.deadline.getTime(),
    countdown_urgent_at: notice.urgentAt?.getTime() ?? 0,
  },
});

async function phonesFor(message: PushMessage, userIds: readonly string[], app?: AppBuildApp | null) {
  if (!app) return pushToPhones(message, userIds);
  const [android, ios] = await Promise.all([
    pushToAppPhones(message, userIds, app, 'ANDROID'),
    pushToAppPhones(message, userIds, app, 'IOS'),
  ]);
  return [...android, ...ios];
}

/** The phones: a new Live Activity where an iPhone can show one, the notification for every other. */
async function pushPhones(notice: CountdownNotice, message: PushMessage, userIds: readonly string[]) {
  const carded = await startLiveActivities(
    {
      key: notice.key,
      title: notice.title,
      body: notice.body,
      link: notice.linkUrl ?? '/',
      until: notice.deadline,
      urgent_at: notice.urgentAt ?? null,
    },
    userIds,
    notice.app
  );
  const rest = carded.length > 0 ? { ...message, skipTokens: new Set(carded.map((phone) => phone.token)) } : message;
  const cards: PushOutcome[] = carded.map(({ user_id }) => ({ user_id, device: 'IOS', accepted: true }));
  return [...(await phonesFor(rest, userIds, notice.app)), ...cards];
}

/** Sends it to these people's browsers and phones. Past its deadline nothing is sent. */
export async function sendCountdownPush(notice: CountdownNotice, userIds: readonly string[]): Promise<PushOutcome[]> {
  if (notice.deadline.getTime() <= Date.now()) return [];
  const message = messageOf(notice);
  await ensureVapid();
  const [browsers, phones] = await Promise.all([
    pushToBrowsers(message, userIds),
    pushPhones(notice, message, userIds),
  ]);
  return [...browsers, ...phones];
}

/** Takes the countdown down early: Android's notification and the iPhone's Live Activity. */
export async function pushCountdownCancel(key: string, userIds: readonly string[]): Promise<void> {
  await Promise.all([cancelAndroidCountdown(key, userIds), endLiveActivitiesOf(key, userIds)]);
}
