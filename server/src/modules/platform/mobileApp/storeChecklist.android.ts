import { PAGE_ALIGN, inspectAab, type AabReport } from '@modules/platform/appBuild/aabInspect';
import type { IAppBuild } from '@modules/platform/appBuild/appBuild.model';
import { storedArtifactPath } from '@modules/platform/appBuild/releaseGuards';
import { readPlayCountries } from '@modules/platform/appBuild/googlePlay.gateway';
import { requirePlayConfig } from '@modules/platform/appBuild/playRelease.service';
import type { AppBuildApp } from '@modules/platform/appBuild/appBuild.model';
import type { IMobileDeclarations, MobileAvailability } from './mobileApp.model';
import { block, pass, warn, type ReleaseCheck } from './releaseCheck';

/**
 * The Google Play half of the pre-flight check that is not the listing text:
 * the three App content declarations a person made in the Play Console, and
 * what the app bundle itself says (16 KB page alignment, Advertising ID).
 */

type Declared = Pick<IMobileDeclarations, 'content_rating_at' | 'data_safety_at' | 'ad_id'>;

const CONSOLE_FIX = 'In Google Play Console open App content, finish it, then press “Mark as done” on this check.';

/** What reading the bundle gave: its report, or why there is none. */
export type AabFacts = { report: AabReport; why: '' } | { report: null; why: string };

/** The bundle of this build, read from the build store; a missing or unreadable one says why instead of throwing. */
export async function readAabFacts(build: Pick<IAppBuild, 'artifacts'> | undefined): Promise<AabFacts> {
  if (!build) return { report: null, why: 'There is no successful production build with a stored bundle yet.' };
  try {
    return { report: await inspectAab(await storedArtifactPath(build, 'AAB', 'Google Play')), why: '' };
  } catch (err) {
    return { report: null, why: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Content rating and data safety have no read API, so they pass when a person
 * recorded them or when Google Play already shows the app live (a live app
 * cannot have gone out without them).
 */
function declaredCheck(key: string, label: string, at: Date | null, live: boolean): ReleaseCheck {
  if (at) return pass(key, `Marked done on ${at.toISOString().slice(0, 10)}.`);
  if (live) return pass(key, 'The app is live on Google Play, so this was answered before.');
  return block(key, `${label} has not been confirmed.`, CONSOLE_FIX);
}

/**
 * The Advertising ID answer against the manifest. The bundle asks for the
 * permission or it does not; the Play Console must say the same, or Play
 * refuses the upload. A mismatch is named in both directions.
 */
function adIdCheck(declared: Declared['ad_id'], report: AabReport | null): ReleaseCheck {
  if (declared === 'UNSET') {
    return warn('android_ad_id', 'The Advertising ID answer was not recorded here.', 'Check “Advertising ID” under App content in Google Play Console, then record Yes or No on this check.');
  }
  if (!report || report.adId === null) {
    return warn('android_ad_id', 'The bundle’s manifest could not be read, so the answer was not compared.', 'Build again, or compare the declaration with the manifest by hand.');
  }
  const uses = declared === 'USES';
  if (uses === report.adId) return pass('android_ad_id', uses ? 'Declared and requested.' : 'Not declared, not requested.');
  return uses
    ? block('android_ad_id', 'The Play Console says the app uses the Advertising ID, but the bundle does not request com.google.android.gms.permission.AD_ID.', 'Change the declaration to “No”, or add the permission and build again.')
    : block('android_ad_id', 'The bundle requests com.google.android.gms.permission.AD_ID, but the Play Console says the app does not use the Advertising ID.', 'Change the declaration to “Yes” in Play Console, or remove the permission and build again.');
}

/** Every native library must be built for 16 KB pages, which Google Play requires of new releases. */
function alignmentCheck(facts: AabFacts): ReleaseCheck {
  if (!facts.report) return warn('android_16kb', `Not checked: ${facts.why}`, 'Make a production build, then run the check again.');
  const short = facts.report.libs.filter((lib) => lib.align !== null && lib.align < PAGE_ALIGN).map((lib) => lib.name);
  if (short.length > 0) {
    return block(
      'android_16kb',
      `Not aligned to 16 KB: ${short.join(', ')}.`,
      'Link these libraries with -Wl,-z,max-page-size=16384 (or update the package that ships them) and build again.'
    );
  }
  const unread = facts.report.libs.filter((lib) => lib.align === null).map((lib) => lib.name);
  return unread.length > 0
    ? warn('android_16kb', `Could not read the header of: ${unread.join(', ')}.`, 'Check these libraries by hand with a 16 KB alignment tool.')
    : pass('android_16kb', `${facts.report.libs.length} native libraries checked.`);
}

const INDIA = 'IN';

const PLAY_FIX = 'In Google Play Console open Production → Countries/regions and set them, then run the check again.';

/**
 * Where Google Play offers the app against the saved Availability. Play's API
 * can read a track's countries but a release cannot change them, so a
 * difference is a warning that names where to change it, never something the
 * release pretends to fix.
 */
export async function androidCountriesItem(app: AppBuildApp, target: MobileAvailability): Promise<ReleaseCheck> {
  try {
    const { countries, restOfWorld } = await readPlayCountries(await requirePlayConfig(app));
    const indiaOnly = !restOfWorld && countries.length === 1 && countries[0] === INDIA;
    const global = restOfWorld || countries.length > 1;
    if (target === 'INDIA' ? indiaOnly : global) return pass('android_countries', indiaOnly ? 'Offered in India only.' : 'Offered in more than one country.');
    const where = restOfWorld ? 'every country' : countries.join(', ') || 'no country';
    return warn('android_countries', `Google Play offers the app in ${where}; Availability is ${target === 'INDIA' ? 'India only' : 'Global'}.`, PLAY_FIX);
  } catch (err) {
    return warn('android_countries', `Not checked: ${err instanceof Error ? err.message : String(err)}`, 'Connect Google Play in Environment Variables → Builds & releases, then run the check again.');
  }
}

/** Everything about Google Play that is neither listing text nor the release itself. */
export function androidDeclarationItems(declared: Declared, live: boolean, facts: AabFacts): ReleaseCheck[] {
  return [
    declaredCheck('android_content_rating', 'The content rating', declared.content_rating_at, live),
    declaredCheck('android_data_safety', 'The data safety form', declared.data_safety_at, live),
    adIdCheck(declared.ad_id, facts.report),
    alignmentCheck(facts),
  ];
}
