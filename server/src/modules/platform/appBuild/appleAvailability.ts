import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { mobileAppState } from '@modules/platform/mobileApp/mobileApp.state';
import { applyAppAvailability } from './ascAvailability.gateway';
import type { AppBuildApp } from './appBuild.model';

/**
 * Where the app is sold on the App Store, set from the saved Availability
 * setting during a release. It never fails the release: Apple's availability
 * calls are the least settled part of the API, so a refusal is written to the
 * audit trail with Apple's words and the person sets the countries in App
 * Store Connect → Pricing and Availability.
 */
export async function applyAppleAvailability(app: AppBuildApp, token: string, ascAppId: string): Promise<void> {
  const { availability } = await mobileAppState(app, 'IOS');
  try {
    const result = await applyAppAvailability(token, ascAppId, availability);
    if (result.already) return;
    await recordMobileAudit({
      app,
      platform: 'IOS',
      action: 'AVAILABILITY_APPLIED',
      summary: `App Store availability set to ${availability} (${result.changed} territories written).`,
      actor: 'release',
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    logs.server.warn('appBuild', 'appleAvailabilityFailed', { app, availability, reason });
    await recordMobileAudit({
      app,
      platform: 'IOS',
      action: 'AVAILABILITY_APPLIED',
      summary: `App Store availability was not set to ${availability}: ${reason} Set the countries in App Store Connect → Pricing and Availability.`,
      actor: 'release',
    });
  }
}
