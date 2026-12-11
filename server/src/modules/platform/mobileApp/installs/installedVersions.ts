import { badInput } from '@modules/platform/appBuild/releaseGuards';
import { compareVersions } from '@modules/platform/analytics/clickstream/config/versionMatch';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { AppInstallVersionModel } from './appInstallVersion.model';
import { ACTIVE_DAYS } from './installs.limits';
import { storePresence, type StorePresence } from './storePresence';

/**
 * Which versions of one app people have installed on one platform, beside the
 * version the store hands out now. Counts devices seen within `active_days`
 * (a device that stopped opening the app is not still counted), and accounts.
 */

/**
 * LIVE: the store's current version. NEWER: ahead of it (testers, a staged
 * rollout). OUTDATED: behind it. NOT_REPORTED: a build from before versions
 * were sent. UNCOMPARED: the store's live version is not known.
 */
export type InstalledVersionState = 'LIVE' | 'NEWER' | 'OUTDATED' | 'NOT_REPORTED' | 'UNCOMPARED';

export interface InstalledVersionRow {
  version: string;
  state: InstalledVersionState;
  devices: number;
  users: number;
  last_seen_at: string;
}

export interface InstalledVersions {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  active_days: number;
  store: StorePresence;
  rows: InstalledVersionRow[];
  devices: number;
  users: number;
  outdated_devices: number;
  /** Accounts with an older version and none at the live one: whom an update notice would reach. */
  outdated_users: number;
  not_reported_devices: number;
}

export function stateOf(version: string, live: string | null): InstalledVersionState {
  if (!version) return 'NOT_REPORTED';
  if (!live) return 'UNCOMPARED';
  const diff = compareVersions(version, live);
  if (diff === 0) return 'LIVE';
  return diff > 0 ? 'NEWER' : 'OUTDATED';
}

/** The window asked for, as a whole number of days within the bounds. */
export function activeDaysOf(days: number | null | undefined): number {
  if (days === null || days === undefined) return ACTIVE_DAYS.default;
  if (!Number.isInteger(days) || days < ACTIVE_DAYS.min || days > ACTIVE_DAYS.max) {
    throw badInput(`Active days must be a whole number from ${ACTIVE_DAYS.min} to ${ACTIVE_DAYS.max}.`);
  }
  return days;
}

const scope = (app: AppBuildApp, platform: AppBuildPlatform, days: number) => ({
  app,
  platform,
  last_seen_at: { $gte: new Date(Date.now() - days * 86_400_000) },
});

interface VersionGroup {
  _id: string;
  devices: number;
  users: number;
  last: Date;
}

interface UserGroup {
  _id: unknown;
  versions: string[];
}

/** Devices and accounts per version, newest version first. */
async function versionGroups(app: AppBuildApp, platform: AppBuildPlatform, days: number): Promise<VersionGroup[]> {
  const groups = await AppInstallVersionModel.aggregate<VersionGroup>([
    { $match: scope(app, platform, days) },
    { $group: { _id: { version: '$version', user: '$user_id' }, devices: { $sum: 1 }, last: { $max: '$last_seen_at' } } },
    { $group: { _id: '$_id.version', devices: { $sum: '$devices' }, users: { $sum: 1 }, last: { $max: '$last' } } },
  ]);
  return groups.sort((a, b) => compareVersions(b._id, a._id));
}

/**
 * The accounts an update notice is for: on an older version, and on none at or
 * past the live one (somebody who updated on a second phone is not told again).
 */
export async function outdatedUserIds(app: AppBuildApp, platform: AppBuildPlatform, days: number, live: string): Promise<string[]> {
  const users = await AppInstallVersionModel.aggregate<UserGroup>([
    { $match: { ...scope(app, platform, days), version: { $ne: '' } } },
    { $group: { _id: '$user_id', versions: { $addToSet: '$version' } } },
  ]);
  return users
    .filter(({ versions }) => versions.every((version) => compareVersions(version, live) < 0))
    .map(({ _id }) => String(_id));
}

export async function installedVersions(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  activeDays?: number | null,
  refresh = false
): Promise<InstalledVersions> {
  const days = activeDaysOf(activeDays);
  const [store, groups] = await Promise.all([storePresence(app, platform, refresh), versionGroups(app, platform, days)]);
  const rows = groups.map((group) => ({
    version: group._id,
    state: stateOf(group._id, store.live_version),
    devices: group.devices,
    users: group.users,
    last_seen_at: group.last.toISOString(),
  }));
  const sum = (state: InstalledVersionState | null) =>
    rows.filter((row) => state === null || row.state === state).reduce((total, row) => total + row.devices, 0);
  const outdated = store.live_version ? await outdatedUserIds(app, platform, days, store.live_version) : [];
  const [users] = await AppInstallVersionModel.aggregate<{ n: number }>([
    { $match: scope(app, platform, days) },
    { $group: { _id: '$user_id' } },
    { $count: 'n' },
  ]);
  return {
    app,
    platform,
    active_days: days,
    store,
    rows,
    devices: sum(null),
    users: users?.n ?? 0,
    outdated_devices: sum('OUTDATED'),
    outdated_users: outdated.length,
    not_reported_devices: sum('NOT_REPORTED'),
  };
}
