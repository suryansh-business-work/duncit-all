import { badInput } from '@modules/platform/appBuild/releaseGuards';
import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import { recordMobileAudit } from './mobileApp.audit';
import { MOBILE_AVAILABILITIES, type MobileAvailability } from './mobileApp.model';
import { mobileAppState } from './mobileApp.state';

/**
 * Where an app is sold, kept per app and store. India only is the default
 * because nothing the server knows says a wider audience was asked for.
 * App Store Connect is set from this on every release; Google Play's API cannot
 * change a live app's countries, so there it is only compared.
 */

/** Save the setting. Nothing reaches a store until the next release (iOS) or never (Play). */
export async function setMobileAvailability(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  availability: MobileAvailability,
  by: string
): Promise<MobileAvailability> {
  if (!MOBILE_AVAILABILITIES.includes(availability)) throw badInput('Choose India only or Global.');
  const state = await mobileAppState(app, platform);
  if (state.availability === availability) return availability;
  state.availability = availability;
  state.updated_by = by;
  await state.save();
  await recordMobileAudit({ app, platform, action: 'AVAILABILITY_CHANGED', summary: `Availability set to ${availability}.`, actor: by });
  return availability;
}
