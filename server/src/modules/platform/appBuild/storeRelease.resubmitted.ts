import { appFilter } from './appBuild.apps';
import type { AppBuildApp } from './appBuild.model';
import { StoreReleaseIssueModel, type ReleaseStore } from './storeRelease.model';

/**
 * Note on a store's open rejections which build went back to it. Called only
 * once the store has accepted the submission, never at the press: a push that
 * failed resubmitted nothing.
 */
export async function markResubmitted(app: AppBuildApp, store: ReleaseStore, buildNo: string, by: string): Promise<void> {
  await StoreReleaseIssueModel.updateMany(
    { ...appFilter(app), store, resolved_at: null },
    { $set: { resubmitted_build_no: buildNo, resubmitted_by: by, resubmitted_at: new Date() } }
  );
}
