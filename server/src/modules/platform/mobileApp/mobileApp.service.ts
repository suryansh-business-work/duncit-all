import { appFilter } from '@modules/platform/appBuild/appBuild.apps';
import {
  AppBuildModel,
  type AppBuildApp,
  type AppBuildPlatform,
  type IAppBuild,
} from '@modules/platform/appBuild/appBuild.model';
import {
  configuredIdentifier,
  MOBILE_APP_LIST,
  MOBILE_APPS,
  playAccountJson,
  type MobileAppDefinition,
  type MobileReleaseTarget,
} from '@modules/platform/appBuild/appRegistry';
import { currentSigning, readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { StoreReleaseIssueModel } from '@modules/platform/appBuild/storeRelease.model';
import { appStoreConnectConnection, googlePlayConnection } from '@modules/platform/envEntry/envEntry.connection';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { recordMobileAudit } from './mobileApp.audit';
import { distributionStateOf, mobileAppState } from './mobileApp.state';

/**
 * Both applications as the overview and the workspaces show them. Read from
 * stored rows and the environment store only — nothing here waits on a store,
 * so the page opens at once and each tab reads its own store live.
 */

const TARGETS: Record<AppBuildPlatform, readonly MobileReleaseTarget[]> = {
  ANDROID: ['PLAY_INTERNAL', 'PLAY_CLOSED', 'PLAY_PRODUCTION'],
  IOS: ['TESTFLIGHT', 'APP_REVIEW'],
};

const pubBuild = (doc: Pick<IAppBuild, '_id' | 'build_no' | 'version' | 'build_number' | 'status' | 'app_env' | 'created_at'> | null) =>
  doc && {
    id: String(doc._id),
    build_no: doc.build_no,
    version: doc.version,
    build_number: doc.build_number,
    status: doc.status,
    app_env: doc.app_env,
    created_at: doc.created_at.toISOString(),
  };

const newestBuild = (app: AppBuildApp, platform: AppBuildPlatform, extra: Record<string, unknown> = {}) =>
  AppBuildModel.findOne({ ...appFilter(app), platform, ...extra }).sort({ created_at: -1 });

/** The newest production push this server completed — sent to the store, not necessarily out yet. */
async function latestRelease(app: AppBuildApp, platform: AppBuildPlatform) {
  const doc = await newestBuild(
    app,
    platform,
    platform === 'IOS'
      ? { app_store_releases: { $elemMatch: { track: 'APP_STORE', status: 'RELEASED' } } }
      : { play_releases: { $elemMatch: { track: 'PRODUCTION', status: 'RELEASED' } } }
  );
  if (!doc) return null;
  const finished =
    platform === 'IOS'
      ? [...doc.app_store_releases].reverse().find((r) => r.track === 'APP_STORE' && r.status === 'RELEASED')?.finished_at
      : [...doc.play_releases].reverse().find((r) => r.track === 'PRODUCTION' && r.status === 'RELEASED')?.finished_at;
  return {
    build_no: doc.build_no,
    version: doc.version,
    build_number: doc.build_number,
    at: finished?.toISOString() ?? null,
  };
}

async function storeConnection(app: AppBuildApp, platform: AppBuildPlatform) {
  if (platform === 'IOS') return { configured: (await readAscConfig(app)) !== null, shared: app !== 'DUNCIT' };
  const [{ json, shared }, identifier] = await Promise.all([playAccountJson(app), configuredIdentifier(app, platform)]);
  return { configured: Boolean(json && identifier), shared };
}

async function platformOf(definition: MobileAppDefinition, platform: AppBuildPlatform) {
  const { app } = definition;
  const [identifier, connection, state, build, production, release, openIssues, signing, fingerprintBuild] = await Promise.all([
    configuredIdentifier(app, platform),
    storeConnection(app, platform),
    mobileAppState(app, platform),
    newestBuild(app, platform),
    newestBuild(app, platform, { app_env: 'PRODUCTION', status: 'SUCCESS' }),
    latestRelease(app, platform),
    StoreReleaseIssueModel.countDocuments({
      ...appFilter(app),
      store: platform === 'IOS' ? 'APP_STORE' : 'GOOGLE_PLAY',
      resolved_at: null,
    }),
    platform === 'IOS' ? currentSigning(app) : null,
    platform === 'ANDROID' ? newestBuild(app, platform, { signing_fingerprint: { $nin: ['', null] } }) : null,
  ]);
  return {
    platform,
    identifier,
    distribution: definition.distribution[platform],
    distribution_state: distributionStateOf(app, platform, state),
    store_configured: connection.configured,
    shared_account: connection.shared,
    latest_build: pubBuild(build),
    latest_production_build: pubBuild(production),
    latest_release: release,
    open_issues: openIssues,
    release_targets: [...TARGETS[platform]],
    signing,
    signing_fingerprint: fingerprintBuild?.signing_fingerprint ?? '',
    signing_fingerprint_build_no: fingerprintBuild?.build_no ?? '',
    connection_ok: state.connection.checked_at ? state.connection.ok : null,
    connection_message: state.connection.message,
    connection_checked_at: state.connection.checked_at?.toISOString() ?? null,
    connection_checked_by: state.connection.by,
    availability: state.availability,
  };
}

async function pubApp(definition: MobileAppDefinition) {
  const [android, ios] = await Promise.all([platformOf(definition, 'ANDROID'), platformOf(definition, 'IOS')]);
  return {
    app: definition.app,
    name: definition.name,
    audience: definition.audience,
    slug: definition.slug,
    staged_rollout: definition.stagedRollout,
    supports_tablet: definition.supportsTablet,
    android,
    ios,
  };
}

export const mobileApps = () => Promise.all(MOBILE_APP_LIST.map(pubApp));
export const mobileApp = (app: AppBuildApp) => pubApp(MOBILE_APPS[app]);

/**
 * Ask the store whether this app's own credentials reach this app's own record.
 * The same probes as Environment Variables' Test button, pointed at one app —
 * so a shared account is still tested against the app it is used for.
 */
export async function testMobileConnection(app: AppBuildApp, platform: AppBuildPlatform, by: string) {
  const identifier = await configuredIdentifier(app, platform);
  const values: Record<string, string> =
    platform === 'ANDROID'
      ? { service_account_json: (await playAccountJson(app)).json, package_name: identifier }
      : {
          issuer_id: await getRuntimeEnvValue('APP_STORE_CONNECT_ISSUER_ID'),
          key_id: await getRuntimeEnvValue('APP_STORE_CONNECT_KEY_ID'),
          private_key: await getRuntimeEnvValue('APP_STORE_CONNECT_PRIVATE_KEY'),
          bundle_id: identifier,
        };
  const probe = platform === 'ANDROID' ? googlePlayConnection : appStoreConnectConnection;
  const result = await probe((name: string) => values[name] ?? '');
  const state = await mobileAppState(app, platform);
  state.connection = { ok: result.ok, message: result.message, by, checked_at: new Date() };
  await state.save();
  await recordMobileAudit({ app, platform, action: 'CONNECTION_TESTED', summary: result.message, actor: by });
  return { ok: result.ok, message: result.message, details: result.details };
}
