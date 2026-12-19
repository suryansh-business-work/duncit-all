import { Types } from 'mongoose';
import { logs } from '@observability/log';
import type { AuthUser } from '@context';
import { writeInbox } from '@modules/engagement/notification/notification.inbox';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import { pushToAppPhones, tallyPushes } from '@modules/engagement/notification/notification.push';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MOBILE_APPS } from '@modules/platform/appBuild/appRegistry';
import { badInput } from '@modules/platform/appBuild/releaseGuards';
import { recordMobileAudit } from '../mobileApp.audit';
import { AppUpdateNoticeModel, type IAppUpdateNotice } from './appUpdateNotice.model';
import { activeDaysOf, outdatedUserIds } from './installedVersions';
import { UPDATE_NOTICE_COOLDOWN_HOURS, UPDATE_NOTICE_LIMITS } from './installs.limits';
import { storePresence } from './storePresence';

/**
 * Tell everybody on an older version of one app and platform that a new one is
 * out: an inbox row on that platform and a push to that app's phones only, both
 * opening the store page. A person presses it, so every press carries its own
 * idempotency key — a double press or a retry after a dropped connection sends
 * once — and one live version is announced at most once a day per platform.
 */

/** Duncit CRM registers no push token: it shows a new version on its own Settings screen. */
const NO_PUSH: ReadonlySet<AppBuildApp> = new Set<AppBuildApp>(['CRM']);

/** Whether an application's phones can be sent an update notice at all. */
export const canNotify = (app: AppBuildApp): boolean => !NO_PUSH.has(app);
const KEY_RE = /^[\w-]{8,100}$/;
const DUPLICATE_KEY = 11000;

export interface UpdateNoticeInput {
  title: string;
  body: string;
  active_days?: number | null;
  idempotency_key: string;
}

export const pubUpdateNotice = (doc: IAppUpdateNotice) => ({
  id: String(doc._id),
  app: doc.app,
  platform: doc.platform,
  live_version: doc.live_version,
  status: doc.status,
  users: doc.users,
  delivered: doc.delivered,
  failed: doc.failed,
  error: doc.error,
  sent_by: doc.sent_by,
  created_at: doc.created_at.toISOString(),
});

function textOf(field: 'title' | 'body', raw: unknown): string {
  const value = String(raw ?? '').trim();
  const max = UPDATE_NOTICE_LIMITS[field];
  if (!value) throw badInput(`The ${field} is empty.`);
  if (value.length > max) throw badInput(`The ${field} is ${value.length} characters; at most ${max}.`);
  return value;
}

const isDuplicate = (err: unknown): boolean => Object(err).code === DUPLICATE_KEY;

async function alreadyAnnounced(app: AppBuildApp, platform: AppBuildPlatform, live: string): Promise<boolean> {
  const since = new Date(Date.now() - UPDATE_NOTICE_COOLDOWN_HOURS * 3_600_000);
  const recent = await AppUpdateNoticeModel.exists({ app, platform, live_version: live, status: { $ne: 'FAILED' }, created_at: { $gte: since } });
  return Boolean(recent);
}

/** Inbox rows on this platform, then the pushes; the notice records how it went either way. */
async function deliver(notice: IAppUpdateNotice, userIds: string[], senderId: string): Promise<void> {
  const notification = await NotificationModel.create({
    title: notice.title,
    body: notice.body,
    link_url: notice.link_url,
    scope: 'USER',
    target_user_ids: userIds.map((id) => new Types.ObjectId(id)),
    sent_by: Types.ObjectId.isValid(senderId) ? new Types.ObjectId(senderId) : null,
    devices: [notice.platform],
  });
  await writeInbox(notification._id, userIds, { devices: [notice.platform] });
  const message = { _id: notification._id, title: notice.title, body: notice.body, image_url: null, link_url: notice.link_url };
  const { delivered, failed } = tallyPushes(await pushToAppPhones(message, userIds, notice.app, notice.platform));
  notification.delivered_count = delivered;
  notification.failed_count = failed;
  await notification.save();
  Object.assign(notice, { status: 'SENT', notification_id: notification._id, delivered, failed });
  await notice.save();
}

export async function notifyOutdatedAppUsers(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  input: UpdateNoticeInput,
  user: AuthUser
): Promise<ReturnType<typeof pubUpdateNotice>> {
  if (!canNotify(app)) {
    throw badInput(`${MOBILE_APPS[app].name} does not receive push notifications; it shows a new version on its own Settings screen.`);
  }
  const key = String(input.idempotency_key ?? '').trim();
  if (!KEY_RE.test(key)) throw badInput('Send a fresh idempotency key (8–100 letters, digits, - or _) with every press.');
  const title = textOf('title', input.title);
  const body = textOf('body', input.body);
  const days = activeDaysOf(input.active_days);
  const sent = await AppUpdateNoticeModel.findOne({ idempotency_key: key });
  if (sent) return pubUpdateNotice(sent);

  const store = await storePresence(app, platform);
  const live = store.live_version;
  if (!live) throw badInput('The store’s live version could not be read, so nobody can be called out of date. Check the store connection.');
  if (await alreadyAnnounced(app, platform, live)) {
    throw badInput(`People on older versions were already told about ${live} in the last ${UPDATE_NOTICE_COOLDOWN_HOURS} hours.`);
  }
  const userIds = await outdatedUserIds(app, platform, days, live);
  if (userIds.length === 0) throw badInput(`Nobody seen in the last ${days} days is on a version older than ${live}.`);

  const by = user.email ?? user.id;
  let notice: IAppUpdateNotice;
  try {
    notice = await AppUpdateNoticeModel.create({
      app,
      platform,
      idempotency_key: key,
      live_version: live,
      title,
      body,
      link_url: store.store_url,
      users: userIds.length,
      sent_by: by,
    });
  } catch (error) {
    // The same press arriving twice at once: the first one sends, the second answers with it.
    const twin = isDuplicate(error) ? await AppUpdateNoticeModel.findOne({ idempotency_key: key }) : null;
    if (twin) return pubUpdateNotice(twin);
    throw error;
  }
  try {
    await deliver(notice, userIds, user.id);
  } catch (error_) {
    const error = error_ instanceof Error ? error_.message : String(error_);
    Object.assign(notice, { status: 'FAILED', error });
    await notice.save();
    logs.server.error('mobileApp', 'updateNotice', { error: error_, app, platform, notice: String(notice._id) });
    throw error_;
  }
  await recordMobileAudit({
    app,
    platform,
    action: 'USERS_NOTIFIED',
    summary: `${userIds.length} on versions before ${live}: ${notice.delivered} pushes delivered, ${notice.failed} failed`,
    actor: by,
  });
  return pubUpdateNotice(notice);
}

/** One app and platform's notices, newest first, for the page's history line. */
export async function recentUpdateNotices(app: AppBuildApp, platform: AppBuildPlatform, limit = 5) {
  const docs = await AppUpdateNoticeModel.find({ app, platform }).sort({ created_at: -1 }).limit(limit);
  return docs.map(pubUpdateNotice);
}
