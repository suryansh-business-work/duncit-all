import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import type { AppBuildApp } from './appBuild.model';
import { configuredIdentifier } from './appRegistry';
import { createAppStoreProfile, ensureBundleId } from './appStoreConnect.gateway';
import { companionBundleId, isCompanionApp } from './iosSigning.crm';
import { IosWidgetSigningModel, type IIosWidgetSigning } from './iosWidgetSigning.model';
import { ascTokenOrThrow, badInput, expiredSigning, isExpired, newest, noSigning, requireAscConfig } from './iosSigning.service';

/**
 * Signing for the countdown Live Activity's widget extension (the local module
 * app/mobile-app/modules/request-countdown).
 *
 * An extension is its own App ID with its own App Store profile, signed with
 * the member app's certificate. Both are made through the App Store Connect key
 * the first time a build asks, and again after the certificate changes, so
 * nothing has to be clicked in Apple Developer. The widget uses no capability.
 */
const WIDGET_SUFFIX = '.countdown';

/** The apps that carry the countdown module: the member app and the studios. */
async function hostBundleId(app: AppBuildApp): Promise<string> {
  if (app === 'CRM') throw badInput('Duncit CRM has no countdown widget.');
  return isCompanionApp(app) ? companionBundleId(app) : configuredIdentifier('DUNCIT', 'IOS');
}

async function createProfile(
  app: AppBuildApp,
  token: string,
  bundleId: string,
  certificateId: string,
  by: string
): Promise<IIosWidgetSigning> {
  try {
    const bundleIdId = await ensureBundleId(token, bundleId);
    // Profile names must be unique on the team, and take letters, digits and spaces.
    const profileName = `${bundleId.replaceAll('.', ' ')} App Store ${Date.now()}`;
    const profile = await createAppStoreProfile(token, bundleIdId, certificateId, profileName);
    const doc = await IosWidgetSigningModel.create({
      app,
      bundle_id: bundleId,
      certificate_id: certificateId,
      profile_uuid: profile.uuid,
      profile_name: profile.name,
      profile_base64: profile.contentBase64,
      created_by: by,
    });
    logs.server.warn('appBuild', 'iosWidgetSigningGenerated', { by, bundle_id: bundleId, profile_uuid: profile.uuid });
    await recordMobileAudit({
      app,
      platform: 'IOS',
      action: 'SIGNING_GENERATED',
      summary: `${bundleId} · countdown widget profile`,
      actor: by,
    });
    return doc;
  } catch (err) {
    throw badInput(err instanceof Error ? err.message : String(err));
  }
}

/** The widget's profile on the current certificate, for that app's iOS workflow. */
export async function iosWidgetSigning(app: AppBuildApp, by: string) {
  const { creds } = await requireAscConfig();
  const bundleId = `${await hostBundleId(app)}${WIDGET_SUFFIX}`;
  const current = await newest();
  if (!current) throw noSigning();
  if (isExpired(current)) throw expiredSigning();

  const existing = await IosWidgetSigningModel.findOne({
    bundle_id: bundleId,
    certificate_id: current.certificate_id,
  }).sort({ created_at: -1 });
  const doc = existing ?? (await createProfile(app, ascTokenOrThrow(creds), bundleId, current.certificate_id, by));
  return {
    bundle_id: doc.bundle_id,
    profile_uuid: doc.profile_uuid,
    profile_name: doc.profile_name,
    profile_base64: doc.profile_base64,
  };
}
