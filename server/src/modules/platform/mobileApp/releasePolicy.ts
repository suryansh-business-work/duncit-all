import { badInput } from '@modules/platform/appBuild/releaseGuards';
import { appOf } from '@modules/platform/appBuild/appBuild.apps';
import type { AppBuildApp, IAppBuild } from '@modules/platform/appBuild/appBuild.model';
import {
  configuredIdentifier,
  isPrivateApp,
  isProductionTarget,
  appOwningIdentifier,
  MOBILE_APPS,
  targetPlatform,
  type MobileReleaseTarget,
} from '@modules/platform/appBuild/appRegistry';
import { distributionStateOf, mobileAppState, setupGaps } from './mobileApp.state';
import { readPublicVisibility } from './mobileApp.visibility';
import { block, pass, warn, type ReleaseCheck, type ReleaseCheckStatus } from './releaseCheck';
import { checklistPolicyItems } from './storeChecklist';

/**
 * The rules no release may break, checked on the server from the stored build
 * row — never from what a client says the build is. The preflight dialog shows
 * the same checks; this is what enforces them.
 */

export { pass, warn, block, type ReleaseCheck, type ReleaseCheckStatus };

type ReleasableBuild = Pick<IAppBuild, 'app' | 'platform' | 'bundle_id' | 'build_no' | 'version' | 'artifacts'>;

/**
 * The artifact is this app's own: it was built under the identifier set for its
 * app, and that identifier is no other app's. An old member build that never
 * reported an identifier is let through with a warning; any other app's is not.
 */
async function identityCheck(build: ReleasableBuild, target: MobileReleaseTarget): Promise<ReleaseCheck> {
  const app = appOf(build.app);
  const platform = targetPlatform(target);
  const identifier = await configuredIdentifier(app, platform);
  const { name } = MOBILE_APPS[app];
  if (!identifier) return block('identity', `No identifier is set for ${name}. Add it in Environment Variables → Builds & releases.`);
  const other = await appOwningIdentifier(app, platform, identifier);
  if (other) return block('identity', `${name} and ${MOBILE_APPS[other].name} have the same identifier (${identifier}). Each needs its own.`);
  if (!build.bundle_id) {
    return app === 'DUNCIT'
      ? warn('identity', 'This build is from before builds reported their identifier.')
      : block('identity', `This build did not report its identifier, so it cannot be shown to be ${name}.`);
  }
  if (build.bundle_id !== identifier) {
    return block('identity', `This build is ${build.bundle_id}, but ${name} is released as ${identifier}.`);
  }
  return pass('identity', identifier);
}

/**
 * A private app goes to production only after a person confirmed the store-side
 * restriction, and only while the store shows no public page for it. The public
 * page is read again here: a check from last week proves nothing about today.
 */
async function distributionCheck(app: AppBuildApp, target: MobileReleaseTarget): Promise<ReleaseCheck> {
  const platform = targetPlatform(target);
  if (!isPrivateApp(app, platform)) return pass('distribution');
  const production = isProductionTarget(target);
  const fail = production ? block : warn;
  const state = await mobileAppState(app, platform);
  const answer = await readPublicVisibility(platform, await configuredIdentifier(app, platform));
  state.public_check = { ...answer, checked_at: new Date() };
  await state.save();
  switch (distributionStateOf(app, platform, state)) {
    case 'PUBLICLY_VISIBLE':
      return fail('distribution', `${MOBILE_APPS[app].name} must stay private, but ${answer.detail} It needs a new app record before it can be released.`);
    case 'NOT_CONFIGURED':
      return fail('distribution', 'No organization is set. Add one in Settings → Distribution.');
    case 'NEEDS_CONFIRMATION': {
      const gaps = setupGaps(state);
      const what = gaps.length > 0 ? gaps.join(', ') : 'the private distribution';
      return fail('distribution', `Confirm ${what} in Settings → Distribution.`);
    }
    default:
      if (production && answer.visible === 'UNKNOWN') {
        return block('distribution', `It could not be checked that this app has no public page: ${answer.detail}`);
      }
      return pass('distribution', state.organizations.map((o) => o.name || o.organization_id).join(', '));
  }
}

/** The checks every push obeys, whichever door it came through. */
export async function policyChecks(build: ReleasableBuild, target: MobileReleaseTarget): Promise<ReleaseCheck[]> {
  const [identity, distribution, listing] = await Promise.all([
    identityCheck(build, target),
    distributionCheck(appOf(build.app), target),
    // What the store itself will ask for is checked on a production push only.
    isProductionTarget(target) ? checklistPolicyItems(build) : Promise.resolve([]),
  ]);
  return [identity, distribution, ...listing];
}

/** Refuse a push that breaks a rule, naming every rule it breaks. */
export async function assertReleasePolicy(build: ReleasableBuild, target: MobileReleaseTarget): Promise<void> {
  const blocked = (await policyChecks(build, target)).filter((check) => check.status === 'BLOCK');
  if (blocked.length > 0) throw badInput(blocked.map((check) => check.detail).join(' '));
}

/** What a person confirmed before a production release, sent back with the press. */
export interface ReleaseConfirmation {
  app: AppBuildApp;
  identifier: string;
  version: string;
  idempotency_key: string;
}

/** Idempotency keys are the client's own; anything this long is not one. */
const MAX_KEY = 100;

/**
 * A production release needs a person to have seen what they are releasing:
 * the app, its store identifier and the version must come back exactly as the
 * server holds them. A testing push needs none of it.
 */
export async function assertConfirmed(
  build: Pick<IAppBuild, 'app' | 'version'>,
  target: MobileReleaseTarget,
  confirm: ReleaseConfirmation | null | undefined
): Promise<string> {
  const key = String(confirm?.idempotency_key ?? '').trim().slice(0, MAX_KEY);
  if (!isProductionTarget(target)) return key;
  if (!confirm || !key) {
    throw badInput('Confirm this production release first: open the release check, read it, and release from there.');
  }
  const app = appOf(build.app);
  const identifier = await configuredIdentifier(app, targetPlatform(target));
  if (confirm.app !== app || confirm.identifier !== identifier || confirm.version !== build.version) {
    throw badInput('What was confirmed is not this build. Open the release check again and confirm it there.');
  }
  return key;
}

/** What a push keeps about how it was distributed. */
export async function releaseRecord(app: AppBuildApp, target: MobileReleaseTarget, releaseNotes: string, idempotencyKey: string) {
  const platform = targetPlatform(target);
  const organizations = isPrivateApp(app, platform)
    ? (await mobileAppState(app, platform)).organizations.map((o) => o.organization_id)
    : [];
  return {
    idempotency_key: idempotencyKey,
    distribution: MOBILE_APPS[app].distribution[platform],
    organizations,
    release_notes: releaseNotes,
  };
}
