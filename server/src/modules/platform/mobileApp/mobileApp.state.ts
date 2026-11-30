import { isPrivateApp } from '@modules/platform/appBuild/appRegistry';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { MobileAppStateModel, type IMobileAppState } from './mobileApp.model';

/**
 * Where one app's private distribution stands. CONFIRMED is a person's word,
 * never the store's: no store API reports the setting, so the state is called
 * what it is and the last public-page check is kept beside it.
 */
export type MobileDistributionState =
  | 'NOT_REQUIRED'
  | 'NOT_CONFIGURED'
  | 'NEEDS_CONFIRMATION'
  | 'CONFIRMED'
  | 'PUBLICLY_VISIBLE';

/** The one state row for an app on a platform, created the first time anyone asks. */
export async function mobileAppState(app: AppBuildApp, platform: AppBuildPlatform): Promise<IMobileAppState> {
  return MobileAppStateModel.findOneAndUpdate(
    { app, platform },
    { $setOnInsert: { app, platform } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

type Setup = Pick<
  IMobileAppState,
  'organizations' | 'enrollment_status' | 'distribution_status' | 'management_status' | 'confirmed_at' | 'public_check'
>;

/** What a person still has to mark as done before the setup can be confirmed. */
export function setupGaps(state: Setup): string[] {
  const gaps: string[] = [];
  if (state.organizations.length === 0) gaps.push('an organization ID');
  if (state.enrollment_status !== 'CONFIRMED') gaps.push('the organization account');
  if (state.distribution_status !== 'CONFIRMED') gaps.push('the private distribution setting');
  return gaps;
}

export function distributionStateOf(app: AppBuildApp, platform: AppBuildPlatform, state: Setup): MobileDistributionState {
  if (!isPrivateApp(app, platform)) return 'NOT_REQUIRED';
  if (state.public_check.visible === 'YES') return 'PUBLICLY_VISIBLE';
  if (state.organizations.length === 0) return 'NOT_CONFIGURED';
  if (setupGaps(state).length > 0 || !state.confirmed_at) return 'NEEDS_CONFIRMATION';
  return 'CONFIRMED';
}

export const pubMobileAppState = (doc: IMobileAppState) => ({
  app: doc.app,
  platform: doc.platform,
  organizations: doc.organizations.map((o) => ({
    organization_id: o.organization_id,
    name: o.name,
    description: o.description,
  })),
  enrollment_status: doc.enrollment_status,
  distribution_status: doc.distribution_status,
  management_status: doc.management_status,
  state: distributionStateOf(doc.app, doc.platform, doc),
  confirmed_at: doc.confirmed_at?.toISOString() ?? null,
  confirmed_by: doc.confirmed_by,
  confirmation_note: doc.confirmation_note,
  verification_source: doc.confirmed_at ? 'OPERATOR' : 'NONE',
  public_visibility: doc.public_check.visible,
  public_detail: doc.public_check.detail,
  public_checked_at: doc.public_check.checked_at?.toISOString() ?? null,
  updated_by: doc.updated_by,
  updated_at: doc.updated_at?.toISOString() ?? null,
});
