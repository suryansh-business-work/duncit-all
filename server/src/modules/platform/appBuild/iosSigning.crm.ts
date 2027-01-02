import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import type { AppBuildApp } from './appBuild.model';
import { appOwningIdentifier, configuredIdentifier, MOBILE_APPS } from './appRegistry';
import { IosSigningModel, type IIosSigning } from './iosSigning.model';
import { createAppStoreProfile, ensureBundleId, ensureCapabilities } from './appStoreConnect.gateway';
import {
  ascTokenOrThrow,
  badInput,
  expiredSigning,
  isExpired,
  newest,
  noSigning,
  pubSigning,
  requireAscConfig,
  signingBundle,
} from './iosSigning.service';

/**
 * iOS signing for the apps that ride on the member app's certificate: Duncit
 * CRM (app/crm-app) and the five studio apps (app/studio-app).
 *
 * An Apple Distribution certificate signs every app of the team, and Apple
 * allows a team very few, so these apps do not get one of their own: each signs
 * with the member app's current certificate (made in Tech → Mobile
 * Applications → Settings) and only needs an App Store profile for its own
 * bundle ID. That profile is made here the first time a build asks, and again
 * after the member identity moves to a new certificate.
 */

/** An app that signs with the member app's certificate. The member app makes its own identity. */
export type CompanionApp = Exclude<AppBuildApp, 'DUNCIT'>;

export const isCompanionApp = (app: AppBuildApp | null | undefined): app is CompanionApp =>
  Boolean(app) && app !== 'DUNCIT';

/** The app's bundle ID from the APP_STORE_CONNECT env entry, refused when missing or another app's. */
export async function companionBundleId(app: CompanionApp): Promise<string> {
  const { name } = MOBILE_APPS[app];
  const id = await configuredIdentifier(app, 'IOS');
  if (!id) {
    throw badInput(`Add the ${name} bundle ID in Environment Variables → App Store Connect.`);
  }
  const owner = await appOwningIdentifier(app, 'IOS', id);
  if (owner) {
    const whose = owner === 'DUNCIT' ? 'the member app’s' : `the ${MOBILE_APPS[owner].name} app’s`;
    throw badInput(`The ${name} bundle ID must be different from ${whose} bundle ID.`);
  }
  return id;
}

/**
 * Whether a profile can sign an app that gets the member app's capabilities:
 * its entitlements carry push. A .mobileprovision is a signed XML plist, so the
 * entitlement's key is plain text inside it.
 */
const carriesPush = (profileBase64: string) =>
  Buffer.from(profileBase64, 'base64').toString('latin1').includes('<key>aps-environment</key>');

/**
 * Register the app's bundle ID if Apple has not seen it, then make an App Store
 * profile for it on the member identity's certificate. The CRM app uses no
 * capability (no push, no associated domains, no Sign in with Apple), so none
 * is switched on; an app that ships the member app's screens gets the member
 * app's capabilities, so its profile carries the entitlements those screens use.
 */
async function createCompanionProfile(
  app: CompanionApp,
  token: string,
  bundleId: string,
  current: IIosSigning,
  by: string
): Promise<IIosSigning> {
  try {
    const bundleIdId = await ensureBundleId(token, bundleId);
    if (MOBILE_APPS[app].iosCapabilities) await ensureCapabilities(token, bundleIdId);
    // Profile names must be unique on the team, and take letters, digits and spaces.
    const profileName = `${bundleId.replaceAll('.', ' ')} App Store ${Date.now()}`;
    const profile = await createAppStoreProfile(token, bundleIdId, current.certificate_id, profileName);
    // Never keep a profile the archive would refuse: the next build asks again.
    if (MOBILE_APPS[app].iosCapabilities && !carriesPush(profile.contentBase64)) {
      throw new Error(`Apple made the ${MOBILE_APPS[app].name} profile without push notifications. Run the build again in a few minutes.`);
    }
    const doc = await IosSigningModel.create({
      app,
      bundle_id: bundleId,
      team_id: current.team_id,
      certificate_id: current.certificate_id,
      certificate_serial: current.certificate_serial,
      certificate_base64: current.certificate_base64,
      private_key_pem: current.private_key_pem,
      profile_id: profile.id,
      profile_uuid: profile.uuid,
      profile_name: profile.name,
      profile_base64: profile.contentBase64,
      expires_at: current.expires_at,
      created_by: by,
    });
    logs.server.warn('appBuild', `${app.toLowerCase()}IosSigningGenerated`, {
      by,
      bundle_id: bundleId,
      certificate_serial: current.certificate_serial,
      profile_uuid: profile.uuid,
    });
    await recordMobileAudit({
      app,
      platform: 'IOS',
      action: 'SIGNING_GENERATED',
      summary: `${bundleId} · certificate ${current.certificate_serial}`,
      actor: by,
    });
    return doc;
  } catch (err) {
    throw badInput(err instanceof Error ? err.message : String(err));
  }
}

/**
 * The app's profile on the current certificate, made if there is none yet.
 * Refuses when its bundle ID is not set, when no member identity exists yet,
 * or when its certificate has expired.
 */
async function ensureCompanionSigning(app: CompanionApp, by: string) {
  const { creds } = await requireAscConfig();
  const bundleId = await companionBundleId(app);
  const current = await newest().select('+private_key_pem');
  if (!current) throw noSigning();
  if (isExpired(current)) throw expiredSigning();

  const existing = await IosSigningModel.findOne({
    app,
    bundle_id: bundleId,
    certificate_id: current.certificate_id,
  })
    .sort({ created_at: -1 })
    .select('+private_key_pem');
  // A profile made while its App ID lacked push cannot sign the app: make it again.
  const usable = existing && (!MOBILE_APPS[app].iosCapabilities || carriesPush(existing.profile_base64));
  const doc = usable ? existing : await createCompanionProfile(app, ascTokenOrThrow(creds), bundleId, current, by);
  return { doc, creds };
}

/** Make one app's signing ready from the portal, without waiting for a build to ask. */
export async function generateCompanionIosSigning(app: CompanionApp, by: string) {
  return pubSigning((await ensureCompanionSigning(app, by)).doc);
}

/** Everything one app's iOS workflow signs and uploads with, refused before any build time is spent. */
export async function companionIosSigningBundle(app: CompanionApp, by: string) {
  const { doc, creds } = await ensureCompanionSigning(app, by);
  logs.server.warn('appBuild', 'iosSigningBundle', { by, app, certificate_serial: doc.certificate_serial });
  return signingBundle(doc, creds);
}

/** Make the CRM app's signing ready from the portal, without waiting for a build to ask. */
export const generateCrmIosSigning = (by: string) => generateCompanionIosSigning('CRM', by);

/** Everything the crm-ios-build workflow signs and uploads with, refused before any build time is spent. */
export const crmIosSigningBundle = (by: string) => companionIosSigningBundle('CRM', by);
