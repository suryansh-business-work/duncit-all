import { asc, AscError } from './appStoreConnect.gateway';

/**
 * The App Store listing, as far as one release needs it: the app-level record
 * (name, subtitle, privacy policy, category), the version-level record
 * (description, keywords, what's new, URLs, copyright), the review contact,
 * and the build attached to the version. Every write is an upsert against
 * whatever App Store Connect already has, so a listing first typed into the
 * website by hand is updated in place rather than duplicated.
 */

export interface AppleReviewContact {
  contactFirstName: string;
  contactLastName: string;
  contactEmail: string;
  contactPhone: string;
  demoAccountName: string;
  demoAccountPassword: string;
  demoAccountRequired: boolean;
  notes: string;
}

export interface AppleListing {
  locale: string;
  name: string;
  subtitle: string;
  privacyPolicyUrl: string;
  primaryCategory: string;
  copyright: string;
  description: string;
  keywords: string;
  whatsNew: string;
  promotionalText: string;
  supportUrl: string;
  marketingUrl: string;
  review: AppleReviewContact;
}

/**
 * States in which a version or app-info record can still be written to.
 * Anything else is live, on its way to being live, or already replaced.
 * READY_FOR_REVIEW is a version a failed push left in an unsent submission.
 */
const EDITABLE_STATES = new Set([
  'PREPARE_FOR_SUBMISSION',
  'DEVELOPER_REJECTED',
  'REJECTED',
  'METADATA_REJECTED',
  'INVALID_BINARY',
  'READY_FOR_REVIEW',
]);

/** The state attribute under whichever name this API version reports it. */
const stateOf = (record: any): string =>
  String(record?.attributes?.appVersionState ?? record?.attributes?.state ?? record?.attributes?.appStoreState ?? '');

/** Attributes with the empty ones dropped: Apple keeps a field it was not sent, and refuses some blanks. */
const compact = (attributes: Record<string, string | boolean>): Record<string, string | boolean> =>
  Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== ''));

const findByLocale = (records: unknown, locale: string): any =>
  (Array.isArray(records) ? records : []).find((r: any) => r.attributes?.locale === locale);

/** One App Store Connect record, as far as these lookups read it. */
interface AscRecord {
  id: string | number;
  attributes?: Record<string, unknown>;
}

const recordsOf = (data: unknown): AscRecord[] => (Array.isArray(data) ? data : []);

/**
 * The app-info record that can be written, or null when the live one is all
 * there is: Apple refuses a name or subtitle on it (409), and opens a draft
 * beside it only along with the app's next version.
 */
export async function draftAppInfo(token: string, appId: string): Promise<string | null> {
  const res = await asc.get(token, `/apps/${appId}/appInfos?limit=10`);
  const draft = recordsOf(res.data).find((i) => EDITABLE_STATES.has(stateOf(i)));
  return draft ? String(draft.id) : null;
}

/** Name, subtitle and privacy policy for the listing's locale. */
export async function upsertAppInfoLocalization(token: string, appInfoId: string, listing: AppleListing): Promise<void> {
  const res = await asc.get(token, `/appInfos/${appInfoId}/appInfoLocalizations?limit=200`);
  const attributes = compact({
    name: listing.name,
    subtitle: listing.subtitle,
    privacyPolicyUrl: listing.privacyPolicyUrl,
  });
  const existing = findByLocale(res.data, listing.locale);
  if (existing) {
    await asc.patch(token, `/appInfoLocalizations/${existing.id}`, {
      type: 'appInfoLocalizations',
      id: String(existing.id),
      attributes,
    });
    return;
  }
  await asc.post(token, '/appInfoLocalizations', {
    type: 'appInfoLocalizations',
    attributes: { ...attributes, locale: listing.locale },
    relationships: { appInfo: { data: { type: 'appInfos', id: appInfoId } } },
  });
}

export async function setPrimaryCategory(token: string, appInfoId: string, categoryId: string): Promise<void> {
  await asc.patch(token, `/appInfos/${appInfoId}`, {
    type: 'appInfos',
    id: appInfoId,
    relationships: { primaryCategory: { data: { type: 'appCategories', id: categoryId } } },
  });
}

/** Whether Apple releases an approved version by itself, or waits for a person in App Store Connect. */
export type AppleReleaseType = 'AFTER_APPROVAL' | 'MANUAL';

export interface EnsuredVersion {
  id: string;
  /**
   * No other version exists: this is the app's first. Apple refuses "What's
   * New" on it (409 STATE_ERROR — there is nothing for it to be new since), so
   * the caller leaves that field out, as fastlane's deliver does.
   */
  first: boolean;
}

/** The app's iOS versions: the one still open for edits, and whether no other exists. */
async function iosVersions(token: string, appId: string): Promise<{ editable: AscRecord | undefined; first: boolean }> {
  const query = new URLSearchParams({ 'filter[platform]': 'IOS', limit: '10' });
  const res = await asc.get(token, `/apps/${appId}/appStoreVersions?${query}`);
  const versions = recordsOf(res.data);
  const editable = versions.find((v) => EDITABLE_STATES.has(stateOf(v)));
  return { editable, first: versions.filter((v) => v !== editable).length === 0 };
}

/** The version still open for edits, left as it is, or null when every version is live or in review. */
export async function openAppStoreVersion(token: string, appId: string): Promise<EnsuredVersion | null> {
  const { editable, first } = await iosVersions(token, appId);
  return editable ? { id: String(editable.id), first } : null;
}

/**
 * The App Store version this build goes out as: the editable one, renamed to
 * this version string if it differs, or a new one. Released after approval,
 * because a push that then needs a second click on the website is not a push.
 */
export async function ensureAppStoreVersion(
  token: string,
  appId: string,
  versionString: string,
  copyright: string,
  releaseType: AppleReleaseType = 'AFTER_APPROVAL'
): Promise<EnsuredVersion> {
  const { editable, first } = await iosVersions(token, appId);
  const attributes = { versionString, copyright, releaseType };
  if (editable) {
    await asc.patch(token, `/appStoreVersions/${editable.id}`, {
      type: 'appStoreVersions',
      id: String(editable.id),
      attributes,
    });
    return { id: String(editable.id), first };
  }
  const created = await asc.post(token, '/appStoreVersions', {
    type: 'appStoreVersions',
    attributes: { platform: 'IOS', ...attributes },
    relationships: { app: { data: { type: 'apps', id: appId } } },
  });
  return { id: String(created.data.id), first };
}

/** Point the version at the processed build. */
export async function attachBuild(token: string, versionId: string, buildId: string): Promise<void> {
  await asc.patch(token, `/appStoreVersions/${versionId}/relationships/build`, { type: 'builds', id: buildId });
}

/** Apple holds a build of this version but has not finished processing it: not a failure, try again later. */
export class BuildNotReadyError extends Error {
  constructor(versionString: string) {
    super(`Apple is still processing the build of version ${versionString} — checking again shortly.`);
    this.name = 'BuildNotReadyError';
  }
}

/** The build the version carries now, or null. */
async function attachedBuildId(token: string, versionId: string): Promise<string | null> {
  const res = await asc.get(token, `/appStoreVersions/${versionId}/build`);
  return res.data?.id ? String(res.data.id) : null;
}

/** The newest processed build of a version string, and whether any is still processing. */
async function latestBuildOf(token: string, appId: string, versionString: string): Promise<{ ready: string | null; processing: boolean }> {
  const query = new URLSearchParams({
    'filter[app]': appId,
    'filter[preReleaseVersion.version]': versionString,
    'fields[builds]': 'processingState,version',
    sort: '-uploadedDate',
    limit: '10',
  });
  const builds = recordsOf((await asc.get(token, `/builds?${query}`)).data);
  const ready = builds.find((b) => b.attributes?.processingState === 'VALID');
  return { ready: ready ? String(ready.id) : null, processing: builds.some((b) => b.attributes?.processingState === 'PROCESSING') };
}

/**
 * Make sure the version carries a build. The build a push just processed
 * (`preferredBuildId`) is attached when the version has another or none; with
 * no preferred build the version keeps the one it has, else takes the newest
 * processed build of its version string. A build Apple is still processing
 * throws BuildNotReadyError, so the push waits instead of failing; none at all
 * is an error that says so.
 */
export async function ensureBuildAttached(
  token: string,
  appId: string,
  versionId: string,
  versionString: string,
  preferredBuildId = ''
): Promise<void> {
  const attached = await attachedBuildId(token, versionId);
  if (attached && (!preferredBuildId || attached === preferredBuildId)) return;
  if (preferredBuildId) {
    await attachBuild(token, versionId, preferredBuildId);
    return;
  }
  const latest = await latestBuildOf(token, appId, versionString);
  if (latest.ready) {
    await attachBuild(token, versionId, latest.ready);
    return;
  }
  if (latest.processing) throw new BuildNotReadyError(versionString);
  throw new Error(`App Store Connect holds no build of version ${versionString} yet — upload one first.`);
}

/** Description, keywords, what's new and URLs for the listing's locale. Returns the localization id. */
export async function upsertVersionLocalization(
  token: string,
  versionId: string,
  listing: AppleListing
): Promise<string> {
  const res = await asc.get(token, `/appStoreVersions/${versionId}/appStoreVersionLocalizations?limit=200`);
  const attributes = compact({
    description: listing.description,
    keywords: listing.keywords,
    whatsNew: listing.whatsNew,
    promotionalText: listing.promotionalText,
    supportUrl: listing.supportUrl,
    marketingUrl: listing.marketingUrl,
  });
  const existing = findByLocale(res.data, listing.locale);
  if (existing) {
    await asc.patch(token, `/appStoreVersionLocalizations/${existing.id}`, {
      type: 'appStoreVersionLocalizations',
      id: String(existing.id),
      attributes,
    });
    return String(existing.id);
  }
  const created = await asc.post(token, '/appStoreVersionLocalizations', {
    type: 'appStoreVersionLocalizations',
    attributes: { ...attributes, locale: listing.locale },
    relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } } },
  });
  return String(created.data.id);
}

/** Who App Review contacts and how they sign in. One record per version. */
export async function upsertReviewDetail(token: string, versionId: string, review: AppleReviewContact): Promise<void> {
  // Apple answers 404, not an empty body, for a version with no review detail yet.
  const current = await asc.get(token, `/appStoreVersions/${versionId}/appStoreReviewDetail`).catch((err) => {
    if (err instanceof AscError && err.status === 404) return { data: null };
    throw err;
  });
  const attributes = {
    ...compact({
      contactFirstName: review.contactFirstName,
      contactLastName: review.contactLastName,
      contactEmail: review.contactEmail,
      contactPhone: review.contactPhone,
      demoAccountName: review.demoAccountName,
      demoAccountPassword: review.demoAccountPassword,
      notes: review.notes,
    }),
    demoAccountRequired: review.demoAccountRequired,
  };
  const id = current.data?.id ? String(current.data.id) : '';
  if (id) {
    await asc.patch(token, `/appStoreReviewDetails/${id}`, { type: 'appStoreReviewDetails', id, attributes });
    return;
  }
  await asc.post(token, '/appStoreReviewDetails', {
    type: 'appStoreReviewDetails',
    attributes,
    relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } } },
  });
}

/** Apple's top-level iOS category ids, for the listing form's picker. */
export async function listCategories(token: string): Promise<string[]> {
  const query = new URLSearchParams({ 'filter[platforms]': 'IOS', 'exists[parent]': 'false', limit: '200' });
  const res = await asc.get(token, `/appCategories?${query}`);
  const ids: string[] = (Array.isArray(res.data) ? res.data : []).map((c: any) => String(c.id));
  ids.sort((a, b) => a.localeCompare(b));
  return ids;
}
