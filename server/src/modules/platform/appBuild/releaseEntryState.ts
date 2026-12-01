import type { IAppBuildAppStoreRelease, IAppBuildPlayRelease } from './appBuild.model';
import type { MobileReleaseState } from './storeRelease.rows';

/**
 * One push in the vocabulary both stores share. A push that ended well says
 * only what THIS server did — sent to testers, sent for review. RELEASED is
 * never said here: whether a version is out is the store's to report, and the
 * Releases table reads it from there.
 */

export function playEntryState(entry: Pick<IAppBuildPlayRelease, 'status' | 'track' | 'draft'>): MobileReleaseState {
  if (entry.status === 'FAILED') return 'FAILED';
  if (entry.status === 'PUSHING') return 'UPLOADING';
  if (entry.track !== 'PRODUCTION') return 'TESTING';
  return entry.draft ? 'READY_FOR_RELEASE' : 'SUBMITTED';
}

export function appleEntryState(entry: Pick<IAppBuildAppStoreRelease, 'status' | 'track' | 'step'>): MobileReleaseState {
  if (entry.status === 'FAILED') return 'FAILED';
  if (entry.status === 'PUSHING') {
    if (entry.step === 'UPLOAD') return 'UPLOADING';
    return entry.step === 'PROCESSING' ? 'PROCESSING' : 'READY_FOR_REVIEW';
  }
  return entry.track === 'TESTFLIGHT' ? 'READY_FOR_TESTING' : 'SUBMITTED';
}

/** The fields every release entry publishes about how it was distributed. Entries from before they were kept have none. */
export const pubReleaseRecord = (entry: IAppBuildPlayRelease | IAppBuildAppStoreRelease) => ({
  distribution: entry.distribution ?? '',
  organizations: entry.organizations ?? [],
  release_notes: entry.release_notes ?? '',
});
