import { badInput, storedArtifactPath } from '@modules/platform/appBuild/releaseGuards';
import { appFilter, appOf } from '@modules/platform/appBuild/appBuild.apps';
import { AppBuildModel, type AppBuildApp, type IAppBuild } from '@modules/platform/appBuild/appBuild.model';
import {
  configuredIdentifier,
  isPrivateApp,
  isProductionTarget,
  MOBILE_APPS,
  playAccountJson,
  targetPlatform,
  type MobileReleaseTarget,
} from '@modules/platform/appBuild/appRegistry';
import { iosSigningForBuild, isExpired, readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { appleListingGaps, getStoreListing, playListingGaps } from '@modules/platform/appBuild/storeListing.service';
import type { ReleaseStore } from '@modules/platform/appBuild/storeRelease.model';
import { latestReleasableBuild } from '@modules/platform/appBuild/storeRelease.service';
import { storePresence } from './installs/storePresence';
import { mobileAppState } from './mobileApp.state';
import { isReleaseLocked } from './releaseLock';
import { block, pass, policyChecks, warn, type ReleaseCheck } from './releasePolicy';

/**
 * What a person reads before a release: exactly what would be sent, where, and
 * everything that stands in its way. The same policy checks run again inside
 * the push, so a client that skips this dialog gains nothing.
 */

const VERSION_RE = /^\d+\.\d+(\.\d+)?$/;
const NUMBER_RE = /^\d+$/;
const PUSH_STALE_MS = 15 * 60_000;

const store = (target: MobileReleaseTarget): ReleaseStore => (targetPlatform(target) === 'IOS' ? 'APP_STORE' : 'GOOGLE_PLAY');
const storeName = (target: MobileReleaseTarget): string => (store(target) === 'APP_STORE' ? 'App Store Connect' : 'Google Play');

async function requireBuild(id: string): Promise<IAppBuild> {
  const build = await AppBuildModel.findById(id);
  if (!build) throw badInput('That build no longer exists');
  return build;
}

function buildCheck(build: IAppBuild, target: MobileReleaseTarget): ReleaseCheck {
  if (build.platform !== targetPlatform(target)) return block('build', `This is not a build for ${storeName(target)}.`);
  if (build.status !== 'SUCCESS') return block('build', 'Only a finished, successful build can be released.');
  return pass('build', build.build_no);
}

const environmentCheck = (build: IAppBuild): ReleaseCheck =>
  build.app_env === 'PRODUCTION'
    ? pass('environment')
    : block('environment', 'This build talks to the staging server. Only a production build can go to a store.');

async function artifactCheck(build: IAppBuild, target: MobileReleaseTarget): Promise<ReleaseCheck> {
  const kind = targetPlatform(target) === 'IOS' ? 'IPA' : 'AAB';
  try {
    await storedArtifactPath(build, kind, storeName(target));
    return pass('artifact', kind);
  } catch (err) {
    return block('artifact', err instanceof Error ? err.message : String(err));
  }
}

function versionCheck(build: IAppBuild, target: MobileReleaseTarget): ReleaseCheck {
  if (!VERSION_RE.test(build.version)) return block('version', `“${build.version}” is not a version a store accepts.`);
  if (NUMBER_RE.test(build.build_number)) return pass('version', `${build.version} (${build.build_number})`);
  return targetPlatform(target) === 'IOS'
    ? block('version', 'This build did not report its build number, which App Store Connect needs. Make a new build.')
    : warn('version', 'This build did not report its version code.');
}

async function credentialCheck(app: AppBuildApp, target: MobileReleaseTarget): Promise<ReleaseCheck> {
  const ready =
    targetPlatform(target) === 'IOS' ? (await readAscConfig(app)) !== null : (await playAccountJson(app)).json !== '';
  return ready
    ? pass('credentials')
    : block('credentials', `${storeName(target)} is not connected for ${MOBILE_APPS[app].name}. Add the key in Environment Variables.`);
}

/** The certificate an iOS build was signed with; an Android build reports its own fingerprint. */
async function signingCheck(build: IAppBuild): Promise<{ check: ReleaseCheck; identity: string }> {
  if (build.platform === 'ANDROID') {
    const identity = build.signing_fingerprint;
    return identity
      ? { check: pass('signing', identity), identity }
      : { check: warn('signing', 'This build did not report the certificate it was signed with.'), identity: '' };
  }
  const signing = await iosSigningForBuild(String(build._id));
  if (!signing) return { check: warn('signing', 'No signing files on this server match this build.'), identity: '' };
  const identity = `${signing.certificate_serial} · ${signing.profile_name}`;
  if (build.bundle_id && signing.bundle_id !== build.bundle_id) {
    return { check: block('signing', `Signed for ${signing.bundle_id}, not ${build.bundle_id}.`), identity };
  }
  if (isExpired({ expires_at: signing.expires_at ? new Date(signing.expires_at) : null })) {
    return { check: block('signing', 'The certificate this build was signed with has expired.'), identity };
  }
  return { check: pass('signing', identity), identity };
}

async function listingChecks(app: AppBuildApp, target: MobileReleaseTarget): Promise<{ checks: ReleaseCheck[]; notes: string }> {
  if (!isProductionTarget(target)) return { checks: [], notes: '' };
  const platform = targetPlatform(target);
  const listing = await getStoreListing(app, platform);
  const gaps = platform === 'IOS' ? appleListingGaps(listing, MOBILE_APPS[app].supportsTablet) : playListingGaps(listing);
  const complete = gaps.length === 0 ? pass('listing') : block('listing', `Still empty in Store Listing: ${gaps.join(', ')}.`);
  const notes = listing.whats_new.trim() ? pass('notes') : warn('notes', 'There are no release notes.');
  return { checks: [complete, notes], notes: listing.whats_new };
}

export const TESTING_OPTIONAL_IOS = 'Optional: App Review does not need a TestFlight build first.';
export const TESTING_OPTIONAL_PLAY = 'Optional: this app already has a production release on Google Play, so it does not need testers first.';

/**
 * Testers are a good idea, never a store rule here. App Review takes a build
 * that never went to TestFlight. Google Play asks for closed testing only before
 * a new personal developer account's first production release; once the app has
 * one live (an organisation account never needed it), testing is optional. Until
 * Play shows that release, the old warning stays.
 */
async function testingCheck(build: IAppBuild, target: MobileReleaseTarget): Promise<ReleaseCheck[]> {
  if (!isProductionTarget(target)) return [];
  const ios = build.platform === 'IOS';
  const tested = ios
    ? build.app_store_releases.some((r) => r.track === 'TESTFLIGHT' && r.status === 'RELEASED')
    : build.play_releases.some((r) => r.track !== 'PRODUCTION' && r.status === 'RELEASED');
  if (tested) return [pass('testing')];
  if (ios) return [pass('testing', TESTING_OPTIONAL_IOS)];
  const play = await storePresence(appOf(build.app), 'ANDROID');
  return [play.live.length ? pass('testing', TESTING_OPTIONAL_PLAY) : warn('testing', 'This build has not been to testers.')];
}

/** Anything of this app and platform still on its way to the store. */
async function conflictCheck(build: IAppBuild, target: MobileReleaseTarget): Promise<ReleaseCheck> {
  const app = appOf(build.app);
  if (isProductionTarget(target) && (await isReleaseLocked(app, build.platform))) {
    return block('conflict', 'Another production release of this application is still processing.');
  }
  const fresh = new Date(Date.now() - PUSH_STALE_MS);
  const busy = await AppBuildModel.exists({
    _id: build._id,
    ...appFilter(app),
    $or: [
      { play_releases: { $elemMatch: { status: 'PUSHING', started_at: { $gt: fresh } } } },
      { app_store_releases: { $elemMatch: { status: 'PUSHING' } } },
    ],
  });
  return busy ? block('conflict', 'This build is already being pushed.') : pass('conflict');
}

export interface ReleasePreflight {
  build_id: string;
  target: MobileReleaseTarget;
  app: AppBuildApp;
  app_name: string;
  identifier: string;
  store: ReleaseStore;
  build_no: string;
  version: string;
  build_number: string;
  app_env: string;
  distribution: string;
  organizations: string[];
  signing_identity: string;
  release_notes: string;
  production: boolean;
  staged_rollout: boolean;
  checks: ReleaseCheck[];
  can_release: boolean;
}

/** Everything the release dialog shows for one build and one target. Reads only, except the public-page check it records. */
export async function releasePreflight(buildId: string, target: MobileReleaseTarget): Promise<ReleasePreflight> {
  const build = await requireBuild(buildId);
  const app = appOf(build.app);
  const platform = targetPlatform(target);
  const definition = MOBILE_APPS[app];
  const signing = await signingCheck(build);
  const listing = await listingChecks(app, target);
  const [artifact, credentials, policy, conflict, identifier, testing] = await Promise.all([
    artifactCheck(build, target),
    credentialCheck(app, target),
    policyChecks(build, target),
    conflictCheck(build, target),
    configuredIdentifier(app, platform),
    testingCheck(build, target),
  ]);
  const checks = [
    buildCheck(build, target),
    environmentCheck(build),
    ...policy,
    artifact,
    versionCheck(build, target),
    credentials,
    signing.check,
    ...listing.checks,
    ...testing,
    conflict,
  ];
  const organizations = isPrivateApp(app, platform) ? (await mobileAppState(app, platform)).organizations : [];
  return {
    build_id: String(build._id),
    target,
    app,
    app_name: definition.name,
    identifier,
    store: store(target),
    build_no: build.build_no,
    version: build.version,
    build_number: build.build_number,
    app_env: build.app_env,
    distribution: definition.distribution[platform],
    organizations: organizations.map((o) => (o.name ? `${o.name} (${o.organization_id})` : o.organization_id)),
    signing_identity: signing.identity,
    release_notes: listing.notes,
    production: isProductionTarget(target),
    staged_rollout: target === 'PLAY_PRODUCTION' && definition.stagedRollout,
    checks,
    can_release: checks.every((check) => check.status !== 'BLOCK'),
  };
}

/** The same, for the build "Submit latest build" would send: the app's newest releasable one. */
export async function latestReleasePreflight(app: AppBuildApp, releaseStore: ReleaseStore): Promise<ReleasePreflight> {
  const build = await latestReleasableBuild(app, releaseStore);
  return releasePreflight(String(build._id), releaseStore === 'APP_STORE' ? 'APP_REVIEW' : 'PLAY_PRODUCTION');
}
