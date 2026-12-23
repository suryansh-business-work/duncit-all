import { asc } from './appStoreConnect.gateway';
import { openAppStoreVersion } from './ascListing.gateway';

/**
 * Three read-only questions the pre-flight check asks App Store Connect that
 * the release itself never needed: whether the age rating was answered,
 * whether the version carries a build, and whether that build has an icon.
 * Nothing here writes. An answer Apple does not give is UNKNOWN, never a guess.
 */

export type AgeRatingState = 'SET' | 'UNSET' | 'UNKNOWN';

interface AscRecord {
  id?: string;
  attributes?: Record<string, unknown>;
}

const recordsOf = (data: unknown): AscRecord[] => (Array.isArray(data) ? (data as AscRecord[]) : []);

/**
 * The age-rating questionnaire of the app's newest app-info record. Apple
 * returns every question as an attribute and leaves the ones nobody answered
 * null, so a declaration whose attributes are all null was never filled in.
 */
export async function readAgeRating(token: string, appId: string): Promise<AgeRatingState> {
  const infos = recordsOf((await asc.get(token, `/apps/${appId}/appInfos?limit=10`)).data);
  const first = infos[0];
  if (!first?.id) return 'UNKNOWN';
  const declaration = (await asc.get(token, `/appInfos/${first.id}/ageRatingDeclaration`)).data as AscRecord | undefined;
  const answers = Object.values(declaration?.attributes ?? {});
  if (answers.length === 0) return 'UNKNOWN';
  return answers.some((answer) => answer !== null && answer !== undefined) ? 'SET' : 'UNSET';
}

export type AttachedBuildState = 'ATTACHED' | 'NO_BUILD' | 'NO_VERSION';

/** Whether the version still open for edits carries a build. */
export async function readAttachedBuild(token: string, appId: string): Promise<AttachedBuildState> {
  const version = await openAppStoreVersion(token, appId);
  if (!version) return 'NO_VERSION';
  const res = await asc.get(token, `/appStoreVersions/${version.id}/build`);
  return res.data?.id ? 'ATTACHED' : 'NO_BUILD';
}

export type BuildIconState = 'YES' | 'NO' | 'NO_BUILD';

/**
 * Whether the newest uploaded build of this version string came with an app
 * icon. Apple reports the icon's token on the build once it has processed the
 * binary; none means the binary has no usable icon.
 */
export async function readBuildIcon(token: string, appId: string, versionString: string): Promise<BuildIconState> {
  const query = new URLSearchParams({
    'filter[app]': appId,
    'filter[preReleaseVersion.version]': versionString,
    'fields[builds]': 'iconAssetToken,processingState',
    sort: '-uploadedDate',
    limit: '1',
  });
  const [build] = recordsOf((await asc.get(token, `/builds?${query}`)).data);
  if (!build) return 'NO_BUILD';
  return build.attributes?.iconAssetToken ? 'YES' : 'NO';
}
