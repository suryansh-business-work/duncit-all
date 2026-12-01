import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { config } from '@/constants/config';
import type { CrmAppLatestBuildsDocument } from '@/graphql/crmAppSettings';

type Downloads = ResultOf<typeof CrmAppLatestBuildsDocument>['crmAppDownload'];
export type LatestBuild = NonNullable<Downloads['production']>;

/** The app on this phone; the build number is null where the phone does not give it (Android). */
export interface InstalledApp {
  version: string;
  buildNumber: string | null;
}

/** `unknown`: nothing here tells the two builds apart (the same version, and no build number). */
export type UpdateState = 'newer' | 'current' | 'unknown';

export const installedApp = (): InstalledApp => ({
  version: Constants.expoConfig?.version ?? '',
  buildNumber: Constants.platform?.ios?.buildNumber ?? null,
});

/** The newest build for this phone, of the environment this app talks to. */
export function latestBuildHere(
  downloads: Downloads,
  os: string = Platform.OS,
  apiUrl: string = config.apiUrl,
): LatestBuild | null {
  const staging = apiUrl.includes('//staging.');
  if (os === 'ios') return (staging ? downloads.ios_staging : downloads.ios_production) ?? null;
  return (staging ? downloads.staging : downloads.production) ?? null;
}

const parts = (version: string): number[] => version.split('.').map((part) => Number(part) || 0);

/** Below, at or above zero as `a` is older than, the same as or newer than `b`. */
export function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** Whether the newest build is newer than the installed app. Said only when it is known. */
export function updateState(installed: InstalledApp, latest: LatestBuild): UpdateState {
  if (!installed.version) return 'unknown';
  const byVersion = compareVersions(latest.version, installed.version);
  if (byVersion !== 0) return byVersion > 0 ? 'newer' : 'current';
  const [here, newest] = [installed.buildNumber, latest.build_number].map(Number);
  if (!here || !newest) return 'unknown';
  return newest > here ? 'newer' : 'current';
}

/** The file a phone installs; an iPhone installs through TestFlight instead, so it has none. */
export const installUrl = (latest: LatestBuild): string | null =>
  latest.artifacts.find((file) => file.kind === 'APK')?.url || null;
