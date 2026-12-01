import { randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { applePrivateKeyPem } from '@modules/access/auth/auth.apple';
import { AppBuildModel } from './appBuild.model';
import type { AppBuildApp } from './appBuild.model';
import { appFilter } from './appBuild.apps';
import { configuredIdentifier, MOBILE_APPS } from './appRegistry';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { IosSigningModel, type IIosSigning } from './iosSigning.model';
import { buildP12, certificateTeamId, newSigningRequest } from './iosSigning.crypto';
import {
  ascToken,
  createAppStoreProfile,
  createDistributionCertificate,
  ensureBundleId,
  ensureCapabilities,
  revokeCertificate,
  type AscCredentials,
} from './appStoreConnect.gateway';

/**
 * iOS signing, made by the server instead of by hand on a Mac.
 *
 * The App Store Connect API key on the APP_STORE_CONNECT env entry is the one
 * thing a person creates; from it, Generate makes an Apple Distribution
 * certificate (for a key pair generated here) and an App Store profile. The
 * ios-build workflow fetches them from here to sign, and the Tech portal
 * downloads them from a build's details.
 */

export type IosSigningFileKind = 'CERTIFICATE' | 'PROFILE' | 'P12' | 'API_KEY';

export const badInput = (msg: string) => new GraphQLError(msg, { extensions: { code: 'BAD_USER_INPUT' } });

const notConfigured = (app: AppBuildApp) =>
  badInput(
    `App Store Connect is not connected for ${MOBILE_APPS[app].name}. Add the API key and bundle ID in Environment Variables → App Store Connect.`
  );

export const noSigning = () =>
  badInput('No iOS signing files yet — generate them in Tech → Mobile Applications → Settings → Signing.');

export const expiredSigning = () =>
  badInput('The iOS signing certificate has expired. Generate new signing files.');

/** Whether an identity's certificate can no longer sign. One that never expires never is. */
export const isExpired = (doc: Pick<IIosSigning, 'expires_at'>) =>
  Boolean(doc.expires_at && doc.expires_at.getTime() <= Date.now());

interface AscConfig {
  creds: AscCredentials;
  bundleId: string;
}

/** The App Store Connect key and one app's bundle ID, or null while any part is missing. Shared with the release and listing services. */
export async function readAscConfig(app: AppBuildApp = 'DUNCIT'): Promise<AscConfig | null> {
  const [issuerId, keyId, privateKey, bundleId] = await Promise.all([
    getRuntimeEnvValue('APP_STORE_CONNECT_ISSUER_ID'),
    getRuntimeEnvValue('APP_STORE_CONNECT_KEY_ID'),
    getRuntimeEnvValue('APP_STORE_CONNECT_PRIVATE_KEY'),
    configuredIdentifier(app, 'IOS'),
  ]);
  const creds = { issuerId: issuerId.trim(), keyId: keyId.trim(), privateKey: privateKey.trim() };
  if (!creds.issuerId || !creds.keyId || !creds.privateKey || !bundleId) return null;
  return { creds, bundleId };
}

/** The App Store Connect key and bundle ID, or a thrown error naming where to configure them. */
export async function requireAscConfig(app: AppBuildApp = 'DUNCIT'): Promise<AscConfig> {
  const config = await readAscConfig(app);
  if (!config) throw notConfigured(app);
  return config;
}

/** What the portal may know about an identity. Never the key or the files. */
export function pubSigning(doc: IIosSigning) {
  return {
    id: String(doc._id),
    bundle_id: doc.bundle_id,
    team_id: doc.team_id,
    certificate_serial: doc.certificate_serial,
    profile_name: doc.profile_name,
    expires_at: doc.expires_at?.toISOString() ?? null,
    created_by: doc.created_by,
    created_at: doc.created_at?.toISOString() ?? null,
  };
}

/** The member app's newest identity. Duncit CRM profiles are kept beside it and never count here. */
export const newest = () => IosSigningModel.findOne(appFilter('DUNCIT')).sort({ created_at: -1 });

/** The newest profile made for one app, as the portal may see it. Null until there is one. */
export async function currentSigning(app: AppBuildApp) {
  const doc = await IosSigningModel.findOne(appFilter(app)).sort({ created_at: -1 });
  return doc ? pubSigning(doc) : null;
}

/** The settings card: whether the key is there, for which app, and its current identity. */
export async function appStoreSettings(app: AppBuildApp = 'DUNCIT') {
  const [config, signing] = await Promise.all([readAscConfig(app), currentSigning(app)]);
  return { configured: Boolean(config), bundleId: config?.bundleId ?? '', signing };
}

/** A password for one .p12. Made per download, so none is ever stored. */
const p12Password = () => randomBytes(16).toString('hex');

/** An App Store Connect API token, or the error that says the pasted key is broken. */
export function ascTokenOrThrow(creds: AscCredentials): string {
  try {
    return ascToken(creds);
  } catch {
    throw badInput('The App Store Connect key cannot sign. Paste the whole .p8 file, BEGIN and END lines included.');
  }
}

/**
 * Make a new identity at Apple and keep it. The App ID and its capabilities
 * are brought in line first, because a profile only carries the entitlements
 * its App ID has. A certificate whose profile then fails is revoked again —
 * Apple allows a team very few, and an orphan would hold one.
 */
export async function generateIosSigning(by: string) {
  const { creds, bundleId } = await requireAscConfig();
  const token = ascTokenOrThrow(creds);
  try {
    const bundleIdId = await ensureBundleId(token, bundleId);
    await ensureCapabilities(token, bundleIdId);
    const request = await newSigningRequest(`${bundleId} distribution`);
    const cert = await createDistributionCertificate(token, request.csrPem);
    // Profile names must be unique on the team, and take letters, digits and spaces.
    const profileName = `${bundleId.replaceAll('.', ' ')} App Store ${Date.now()}`;
    const profile = await createAppStoreProfile(token, bundleIdId, cert.id, profileName).catch(async (err) => {
      await revokeCertificate(token, cert.id).catch((revokeErr) =>
        logs.server.error('appBuild', 'iosSigningRevoke', { error: revokeErr, certificate_id: cert.id })
      );
      throw err;
    });
    const doc = await IosSigningModel.create({
      bundle_id: bundleId,
      team_id: certificateTeamId(cert.contentBase64),
      certificate_id: cert.id,
      certificate_serial: cert.serialNumber,
      certificate_base64: cert.contentBase64,
      private_key_pem: request.privateKeyPem,
      profile_id: profile.id,
      profile_uuid: profile.uuid,
      profile_name: profile.name,
      profile_base64: profile.contentBase64,
      expires_at: cert.expiresAt ? new Date(cert.expiresAt) : null,
      created_by: by,
    });
    logs.server.warn('appBuild', 'iosSigningGenerated', {
      by,
      bundle_id: bundleId,
      certificate_serial: cert.serialNumber,
      profile_uuid: profile.uuid,
    });
    await recordMobileAudit({
      app: 'DUNCIT',
      platform: 'IOS',
      action: 'SIGNING_GENERATED',
      summary: `${bundleId} · certificate ${cert.serialNumber}`,
      actor: by,
    });
    return pubSigning(doc);
  } catch (err) {
    throw badInput(err instanceof Error ? err.message : String(err));
  }
}

/** The identity that was newest when this build ran. Null on Android and on builds from before. */
export async function iosSigningForBuild(buildId: string) {
  const build = await AppBuildModel.findById(buildId, { platform: 1, created_at: 1, app: 1 }).lean();
  if (build?.platform !== 'IOS') return null;
  const doc = await IosSigningModel.findOne({ created_at: { $lte: build.created_at }, ...appFilter(build.app) }).sort({
    created_at: -1,
  });
  return doc ? pubSigning(doc) : null;
}

/**
 * One signing file, for a download from a build's details. The .p12 and the
 * .p8 carry private keys, so every download is logged with who asked.
 */
export async function iosSigningFile(id: string, kind: IosSigningFileKind, by: string) {
  const doc = await IosSigningModel.findById(id).select('+private_key_pem');
  if (!doc) throw badInput('Those signing files no longer exist.');
  logs.server.warn('appBuild', 'iosSigningDownload', { by, kind, certificate_serial: doc.certificate_serial });
  await recordMobileAudit({
    app: doc.app === 'CRM' ? 'CRM' : 'DUNCIT',
    platform: 'IOS',
    action: 'SIGNING_DOWNLOADED',
    summary: `${kind} · certificate ${doc.certificate_serial}`,
    actor: by,
  });
  const base = doc.bundle_id;
  switch (kind) {
    case 'CERTIFICATE':
      return { file_name: `${base}-distribution.cer`, content_base64: doc.certificate_base64, password: '' };
    case 'PROFILE':
      return { file_name: `${base}-app-store.mobileprovision`, content_base64: doc.profile_base64, password: '' };
    case 'P12': {
      const password = p12Password();
      const content = buildP12(doc.private_key_pem, doc.certificate_base64, password);
      return { file_name: `${base}-distribution.p12`, content_base64: content, password };
    }
    case 'API_KEY': {
      const { creds } = await requireAscConfig();
      const pem = applePrivateKeyPem(creds.privateKey);
      return {
        file_name: `AuthKey_${creds.keyId}.p8`,
        content_base64: Buffer.from(pem).toString('base64'),
        password: '',
      };
    }
  }
}

/**
 * Everything the ios-build workflow signs and uploads with, in one answer:
 * the newest identity as a .p12 and a profile, and the API key altool uploads
 * with. Refuses an identity made for another bundle ID or already expired,
 * because either would fail an hour into the build instead of here.
 */
export async function iosSigningBundle(by: string) {
  const { creds, bundleId } = await requireAscConfig();
  const doc = await newest().select('+private_key_pem');
  if (!doc) throw noSigning();
  if (doc.bundle_id !== bundleId) {
    throw badInput(
      `The newest signing files are for ${doc.bundle_id}, but App Store Connect is set to ${bundleId}. Generate new ones.`
    );
  }
  if (isExpired(doc)) throw expiredSigning();
  logs.server.warn('appBuild', 'iosSigningBundle', { by, certificate_serial: doc.certificate_serial });
  return signingBundle(doc, creds);
}

/**
 * One identity as the workflows take it: the .p12 under a fresh password, the
 * profile, and the API key altool uploads with. `doc` must carry its private key.
 */
export function signingBundle(doc: IIosSigning, creds: AscCredentials) {
  const password = p12Password();
  return {
    team_id: doc.team_id,
    bundle_id: doc.bundle_id,
    profile_uuid: doc.profile_uuid,
    profile_name: doc.profile_name,
    profile_base64: doc.profile_base64,
    p12_base64: buildP12(doc.private_key_pem, doc.certificate_base64, password),
    p12_password: password,
    asc_key_id: creds.keyId,
    asc_issuer_id: creds.issuerId,
    asc_private_key: applePrivateKeyPem(creds.privateKey),
  };
}
