import type { Request } from 'express';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { createActivityThrottle } from '@modules/access/user/user.activity';
import { AppInstallVersionModel } from './appInstallVersion.model';
import { installIdentity } from './installIdentity';

/**
 * Keep each device's installed version current, from the requests it makes.
 *
 * Called from `buildContext` for every signed-in request and never awaited, the
 * same way as Admin > Users "Last Activity": throttled in memory to one write
 * per device and version per interval, so a screen that fires ten queries costs
 * one write, and an update (a new version) writes at once. A failed write is
 * logged and tried again on the next request.
 */

export const INSTALL_WRITE_INTERVAL_MS = 30 * 60_000;
const INSTALL_THROTTLE_MAX_ENTRIES = 50_000;
const throttle = createActivityThrottle(INSTALL_WRITE_INTERVAL_MS, INSTALL_THROTTLE_MAX_ENTRIES);

/** The device a row is kept for: its device id, or the account for a build that sends none. */
export const deviceKeyOf = (userId: string, deviceId: string | null | undefined): string =>
  deviceId ? `duid:${deviceId}` : `user:${userId}`;

/**
 * Record what this request says about the installed app. Resolves to whether
 * a write was made; never rejects, so a caller may leave it unawaited.
 */
export async function trackInstalledVersion(
  req: Pick<Request, 'headers'>,
  userId: string,
  deviceId: string | null | undefined,
  now: Date = new Date()
): Promise<boolean> {
  let key = '';
  try {
    if (!Types.ObjectId.isValid(userId)) return false;
    const identity = await installIdentity(req);
    if (!identity) return false;
    const deviceKey = deviceKeyOf(userId, deviceId);
    key = `${identity.app}:${identity.platform}:${deviceKey}:${identity.version}:${userId}`;
    if (!throttle.shouldWrite(key, now.getTime())) return false;
    await AppInstallVersionModel.updateOne(
      { app: identity.app, platform: identity.platform, device_key: deviceKey },
      {
        $set: { user_id: new Types.ObjectId(userId), version: identity.version },
        $max: { last_seen_at: now },
        $setOnInsert: { first_seen_at: now },
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    if (key) throttle.forget(key);
    logs.server.warn('mobileApp', 'installVersion write failed', { error, user_id: userId });
    return false;
  }
}
