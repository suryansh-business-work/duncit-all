import { ascToken, findApp } from '@modules/platform/appBuild/appStoreConnect.gateway';
import { MOBILE_APPS } from '@modules/platform/appBuild/appRegistry';
import type { AppBuildApp, IAppBuild } from '@modules/platform/appBuild/appBuild.model';
import { readAgeRating, readAttachedBuild, readBuildIcon } from '@modules/platform/appBuild/ascReadiness.gateway';
import { matchesTarget, readAppAvailability } from '@modules/platform/appBuild/ascAvailability.gateway';
import { readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { distributionStateOf, setupGaps } from './mobileApp.state';
import type { IMobileAppState, MobileAvailability } from './mobileApp.model';
import { block, pass, warn, type ReleaseCheck } from './releaseCheck';

/**
 * The App Store half of the pre-flight check that needs App Store Connect:
 * whether a build is attached, whether the build has an icon, whether the age
 * rating was answered. Every read is allowed to fail — an answer Apple did not
 * give is a warning that says so, never a block and never a guess.
 */

const ASC_KEYS = ['ios_build', 'ios_icon', 'ios_age_rating', 'ios_countries'] as const;

const notChecked = (key: string, why: string): ReleaseCheck =>
  warn(key, `Not checked: ${why}`, 'Connect App Store Connect in Environment Variables → Builds & releases, then run the check again.');

/** One read, turned into a check; a read that throws becomes a warning carrying Apple’s words. */
async function guarded(key: string, read: () => Promise<ReleaseCheck>): Promise<ReleaseCheck> {
  try {
    return await read();
  } catch (err) {
    return warn(key, `Could not be read from App Store Connect: ${err instanceof Error ? err.message : String(err)}`, 'Run the check again in a minute.');
  }
}

async function buildItem(token: string, appId: string): Promise<ReleaseCheck> {
  switch (await readAttachedBuild(token, appId)) {
    case 'ATTACHED':
      return pass('ios_build', 'A build is attached to the open version.');
    case 'NO_BUILD':
      return warn('ios_build', 'The open version has no build yet.', 'Releasing attaches the newest processed build; wait until Apple has finished processing it.');
    default:
      return warn('ios_build', 'There is no open App Store version yet.', 'Releasing creates one from the build’s version and attaches the build.');
  }
}

async function iconItem(token: string, appId: string, version: string): Promise<ReleaseCheck> {
  if (!version) return notChecked('ios_icon', 'there is no build to read the icon of.');
  switch (await readBuildIcon(token, appId, version)) {
    case 'YES':
      return pass('ios_icon');
    case 'NO':
      return block('ios_icon', 'The newest uploaded build has no app icon.', 'Add the 1024×1024 app icon to the app’s asset catalog and build again.');
    default:
      return warn('ios_icon', `App Store Connect holds no build of ${version} to read the icon from.`, 'Upload the build, then run the check again.');
  }
}

async function ageRatingItem(token: string, appId: string): Promise<ReleaseCheck> {
  switch (await readAgeRating(token, appId)) {
    case 'SET':
      return pass('ios_age_rating');
    case 'UNSET':
      return block('ios_age_rating', 'The age rating questions are not answered.', 'In App Store Connect open the app’s App Information → Age Rating, answer every question, and save.');
    default:
      return warn('ios_age_rating', 'Apple did not say whether the age rating is answered.', 'Open App Store Connect → App Information → Age Rating and check it.');
  }
}

const WORDS: Record<MobileAvailability, string> = { INDIA: 'India only', GLOBAL: 'Global' };

/**
 * Where the App Store sells the app against the saved Availability. A
 * difference is a warning, not a block: the release sets the countries to what
 * is saved, and the line says what that will change.
 */
async function countriesItem(token: string, appId: string, target: MobileAvailability): Promise<ReleaseCheck> {
  const current = await readAppAvailability(token, appId);
  if (current.territories.length === 0) {
    return warn('ios_countries', 'No countries are set on the App Store yet.', `Releasing sets them to ${WORDS[target]}, the Availability saved for this app.`);
  }
  if (matchesTarget(current, target)) return pass('ios_countries', `Sold in ${WORDS[target]}.`);
  const open = current.territories.filter((t) => t.available).length;
  return warn(
    'ios_countries',
    `Sold in ${open} of ${current.territories.length} countries; Availability is ${WORDS[target]}.`,
    `Releasing changes the App Store to ${WORDS[target]}. Change Availability on this app first if that is not wanted.`
  );
}

/** What App Store Connect says about this app, as four checks. */
export async function iosAscItems(
  app: AppBuildApp,
  build: Pick<IAppBuild, 'version'> | undefined,
  availability: MobileAvailability
): Promise<ReleaseCheck[]> {
  const config = await readAscConfig(app);
  if (!config) return ASC_KEYS.map((key) => notChecked(key, `App Store Connect is not connected for ${MOBILE_APPS[app].name}.`));
  const token = ascToken(config.creds);
  let record: { id: string } | null;
  try {
    record = await findApp(token, config.bundleId);
  } catch (err) {
    return ASC_KEYS.map((key) => notChecked(key, err instanceof Error ? err.message : String(err)));
  }
  if (!record) return ASC_KEYS.map((key) => notChecked(key, `App Store Connect has no app record for ${config.bundleId} yet.`));
  const { id } = record;
  return Promise.all([
    guarded('ios_build', () => buildItem(token, id)),
    guarded('ios_icon', () => iconItem(token, id, build?.version ?? '')),
    guarded('ios_age_rating', () => ageRatingItem(token, id)),
    guarded('ios_countries', () => countriesItem(token, id, availability)),
  ]);
}

/**
 * Private distribution, for the app that is not on the public App Store: the
 * stored state only, no store call — the release itself re-reads the public
 * page. Nothing for an app that is public.
 */
export function customAppItem(app: AppBuildApp, state: IMobileAppState): ReleaseCheck[] {
  const result = distributionStateOf(app, 'IOS', state);
  if (result === 'NOT_REQUIRED') return [];
  if (result === 'CONFIRMED') return [pass('ios_custom_app', state.organizations.map((o) => o.name || o.organization_id).join(', '))];
  if (result === 'PUBLICLY_VISIBLE') {
    return [block('ios_custom_app', 'The App Store shows a public page for this app, but it must stay private.', 'Create a new app record set to Custom App distribution.')];
  }
  if (result === 'NOT_CONFIGURED') {
    return [block('ios_custom_app', 'No Apple Business Manager organization is set.', 'Add the organization ID in Settings → Distribution.')];
  }
  const gaps = setupGaps(state);
  return [block('ios_custom_app', `Still to confirm: ${gaps.length ? gaps.join(', ') : 'the private distribution'}.`, 'Confirm it in Settings → Distribution.')];
}
