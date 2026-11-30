import { logs } from '@observability/log';
import { badInput } from '@modules/platform/appBuild/releaseGuards';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MobileReleaseLockModel } from './mobileApp.model';

/**
 * One production release at a time per app and platform, held across builds,
 * people and server processes by the lock collection's unique key.
 */

const DUPLICATE_KEY = 11000;

const lockKey = (app: AppBuildApp, platform: AppBuildPlatform): string => `${app}:${platform}`;

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === DUPLICATE_KEY;

/** Take the lock, or refuse because another production release of this app is still running. */
export async function acquireReleaseLock(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  owner: string,
  ttlMs: number
): Promise<void> {
  const now = new Date();
  try {
    await MobileReleaseLockModel.findOneAndUpdate(
      { key: lockKey(app, platform), expires_at: { $lte: now } },
      { $set: { owner, expires_at: new Date(now.getTime() + ttlMs) } },
      { upsert: true }
    );
  } catch (err) {
    // The key exists, unexpired and owned by another release: the upsert's insert is what failed.
    if (isDuplicateKey(err)) throw badInput('Another production release of this application is still processing. Wait for it to finish.');
    throw err;
  }
}

/** Give the lock back. Best-effort: one that stays behind expires on its own. */
export async function freeReleaseLock(app: AppBuildApp, platform: AppBuildPlatform, owner: string): Promise<void> {
  try {
    await MobileReleaseLockModel.deleteOne({ key: lockKey(app, platform), owner });
  } catch (err) {
    logs.server.error('mobileApp', 'releaseLock', { error: err, app, platform });
  }
}

/** Whether a production release of this app is running now. */
export async function isReleaseLocked(app: AppBuildApp, platform: AppBuildPlatform): Promise<boolean> {
  const held = await MobileReleaseLockModel.exists({ key: lockKey(app, platform), expires_at: { $gt: new Date() } });
  return held !== null;
}
