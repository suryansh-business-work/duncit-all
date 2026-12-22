import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { isInternationalPhone, normalizedPhone } from '@modules/platform/mobileApp/storeChecklist.listing';
import { isEmailAddress } from '@utils/email';
import type { AppBuildApp, AppBuildPlatform } from './appBuild.model';
import { appFilter } from './appBuild.apps';
import { MOBILE_APPS, otherApps } from './appRegistry';
import { StoreListingModel, type IStoreListing } from './storeListing.model';
import { ascToken } from './appStoreConnect.gateway';
import { listCategories } from './ascListing.gateway';
import { readAscConfig } from './iosSigning.service';
import { resealDemoPassword, sealDemoPassword } from './storeListing.secret';
import { LISTING_LIMITS, LISTING_TEXT_LIMITS } from './store.limits';

/**
 * The store listings: one document per app and platform, each read only by its
 * own push. The member app's first listing, from when one document served both
 * stores, is kept under its old key: each of its platforms starts as a copy of
 * it, and a save that names no platform (an older client) still reaches both.
 *
 * Limits are the stores' own. They are checked on SAVE, so an operator learns
 * about a 31-character name while typing it rather than twenty minutes into a
 * push, and checked again when a push reads the listing — `requireAppleListing`
 * and `requirePlayListing` name every field that store still needs.
 */

const badInput = (msg: string) => new GraphQLError(msg, { extensions: { code: 'BAD_USER_INPUT' } });

export { LISTING_LIMITS };

const URL_FIELDS = [
  'privacy_policy_url',
  'support_url',
  'marketing_url',
  'android_feature_graphic',
  'android_icon',
] as const;
const LIST_FIELDS = [
  'iphone_screenshots',
  'ipad_screenshots',
  'android_phone_screenshots',
  'android_tablet_7_screenshots',
  'android_tablet_10_screenshots',
  'website_screenshots',
] as const;
const PLAIN_FIELDS = [
  'locale',
  'primary_category',
  'review_first_name',
  'review_last_name',
  'demo_account_name',
] as const;

const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Anything Apple reads as a web address in the copyright line: a scheme, a
 * www. host or a bare domain like duncit.com. App Store Connect refuses the
 * version with "The copyright must not contain URLs" — twenty minutes into a
 * push, after the build was processed — so it is refused here first.
 */
const URL_LIKE = /https?:\/\/|www\.|\b[\w-]+\.[a-z]{2,}\b/i;
const COPYRIGHT_NO_URL = 'copyright must not contain a URL or web address — Apple wants the year and the owner, e.g. 2026 Duncit.';

/** A sent scalar field as trimmed text; anything that is not a string or number reads as blank. */
const inputText = (value: unknown): string =>
  (typeof value === 'string' || typeof value === 'number' ? String(value) : '').trim();

const LEGACY_KEY = 'store_listing';

const listingKey = (app: AppBuildApp, platform: AppBuildPlatform): string => `${LEGACY_KEY}:${app}:${platform}`;

const upsertListing = (key: string, onInsert: Record<string, unknown>): Promise<IStoreListing> =>
  StoreListingModel.findOneAndUpdate(
    { singleton_key: key },
    { $setOnInsert: { ...onInsert, singleton_key: key } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

/** The listing's own fields, without the document's. */
const copyOf = (doc: IStoreListing): Record<string, unknown> => {
  const fields = [...Object.keys(LISTING_TEXT_LIMITS), ...URL_FIELDS, ...LIST_FIELDS, ...PLAIN_FIELDS, 'demo_account_password', 'demo_account_required', 'updated_by'];
  return Object.fromEntries(fields.map((field) => [field, doc.get(field)]));
};

/**
 * One app's listing on one platform, created the first time anyone asks — for
 * the member app as a copy of the listing it already had, for Duncit CRM blank.
 * Without a platform, the member app's original listing.
 */
export async function getStoreListing(app: AppBuildApp = 'DUNCIT', platform?: AppBuildPlatform | null): Promise<IStoreListing> {
  if (!platform) {
    if (app !== 'DUNCIT') throw badInput(`Name the platform: ${MOBILE_APPS[app].name} has one listing for Android and one for iOS.`);
    return upsertListing(LEGACY_KEY, {});
  }
  const key = listingKey(app, platform);
  const existing = await StoreListingModel.findOne({ singleton_key: key });
  if (existing) return existing;
  const start = app === 'DUNCIT' ? copyOf(await upsertListing(LEGACY_KEY, {})) : {};
  return upsertListing(key, { ...start, app, platform });
}

/**
 * The raw app screens the websites' app phone plays (Store Listing >
 * Websites). Deliberately NOT the store sets: those are designed graphics with
 * a phone frame and a headline already drawn in, which inside the websites'
 * own phone read as a phone within a phone. A read: it never creates the listing.
 */
export async function publicAppScreenshots(): Promise<string[]> {
  const listing = await StoreListingModel.findOne({ singleton_key: 'store_listing' })
    .select('website_screenshots')
    .lean<Pick<IStoreListing, 'website_screenshots'>>();
  return (listing?.website_screenshots ?? []).filter(isHttpsUrl);
}

function assertUrlList(field: string, values: unknown, max: number): string[] {
  if (!Array.isArray(values)) throw badInput(`${field} must be a list of image URLs.`);
  const urls = values.map((v) => String(v ?? '').trim()).filter(Boolean);
  if (urls.length > max) throw badInput(`${field} has ${urls.length} images; the store allows ${max}.`);
  const bad = urls.find((u) => !isHttpsUrl(u));
  if (bad) throw badInput(`${field} holds something that is not an https URL: ${bad}`);
  return urls;
}

/** The copy fields: length-capped, and the copyright line free of web addresses. */
function applyTextFields(doc: IStoreListing, input: Record<string, unknown>): void {
  for (const [field, max] of Object.entries(LISTING_TEXT_LIMITS)) {
    if (input[field] === undefined) continue;
    const value = inputText(input[field]);
    if (value.length > max) throw badInput(`${field} is ${value.length} characters; the stores allow ${max}.`);
    doc.set(field, value);
  }
  if (URL_LIKE.test(doc.copyright)) throw badInput(COPYRIGHT_NO_URL);
}

/** The links and image lists: https only, and no more images than the store takes. */
function applyUrlFields(doc: IStoreListing, input: Record<string, unknown>): void {
  for (const field of URL_FIELDS) {
    if (input[field] === undefined) continue;
    const value = inputText(input[field]);
    if (value && !isHttpsUrl(value)) throw badInput(`${field} must be an https URL.`);
    doc.set(field, value);
  }
  for (const field of LIST_FIELDS) {
    if (input[field] === undefined) continue;
    const max =
      field.startsWith('android_') || field === 'website_screenshots'
        ? LISTING_LIMITS.play_screenshots
        : LISTING_LIMITS.screenshots;
    doc.set(field, assertUrlList(field, input[field], max));
  }
}

/** Every image a listing shows. */
const imagesOf = (doc: IStoreListing): string[] =>
  [...LIST_FIELDS.flatMap((field) => doc[field] ?? []), doc.android_feature_graphic, doc.android_icon].filter(Boolean);

/**
 * One app's listing must never carry another's: the public app's screenshots
 * on the private one (or the reverse) is how an internal app ends up described
 * to strangers. The same image or the same description on two is refused.
 * Website screens are the member app's alone: the public websites play them.
 */
async function assertOwnContent(doc: IStoreListing, app: AppBuildApp): Promise<void> {
  if (app !== 'DUNCIT' && doc.website_screenshots.length > 0) {
    throw badInput(`${MOBILE_APPS[app].name} has no website screens: they are shown on the public websites.`);
  }
  const images = imagesOf(doc);
  const description = doc.description.trim();
  for (const other of otherApps(app)) {
    const theirs = await StoreListingModel.find(appFilter(other));
    const taken = new Set(theirs.flatMap(imagesOf));
    if (images.some((url) => taken.has(url))) {
      throw badInput(`An image here belongs to the ${MOBILE_APPS[other].name} listing. Upload this application’s own.`);
    }
    if (description && theirs.some((l) => l.description.trim() === description)) {
      throw badInput(`This description is the ${MOBILE_APPS[other].name} listing’s. Write one for this application.`);
    }
  }
}

/**
 * The reviewer's password is write-only, so a form that does not know it sends
 * it blank: blank keeps the one that is stored. Removing the account's name
 * removes its password with it.
 */
function applyDemoPassword(doc: IStoreListing, input: Record<string, unknown>): void {
  const typed = inputText(input.demo_account_password);
  if (typed) doc.demo_account_password = sealDemoPassword(typed);
  else if (input.demo_account_name !== undefined && !doc.demo_account_name) doc.demo_account_password = '';
  else if (doc.demo_account_password) doc.demo_account_password = resealDemoPassword(doc.demo_account_password);
}

/**
 * Who App Review calls. Apple refuses a phone that is not +<country code><number>
 * only at submit time, so a number is refused here and saved without spaces.
 */
function applyReviewContact(doc: IStoreListing, input: Record<string, unknown>): void {
  if (input.contact_phone !== undefined) {
    const phone = inputText(input.contact_phone);
    if (phone && !isInternationalPhone(phone)) {
      throw badInput('contact_phone must be written as +<country code><number>, for example +919876543210.');
    }
    doc.set('contact_phone', normalizedPhone(phone));
  }
  if (input.contact_email !== undefined) {
    const email = inputText(input.contact_email);
    if (email && !isEmailAddress(email)) throw badInput('contact_email must be an email address.');
    doc.set('contact_email', email);
  }
}

function applyListingInput(doc: IStoreListing, input: Record<string, unknown>): void {
  applyTextFields(doc, input);
  applyUrlFields(doc, input);
  applyReviewContact(doc, input);
  for (const field of PLAIN_FIELDS) {
    if (input[field] === undefined) continue;
    doc.set(field, inputText(input[field]));
  }
  applyDemoPassword(doc, input);
  if (input.demo_account_required !== undefined) doc.demo_account_required = Boolean(input.demo_account_required);
  if (!doc.locale) doc.locale = 'en-US';
}

/** Apply what was sent, refuse what a store would refuse, keep the rest. */
export async function updateStoreListing(
  input: Record<string, unknown>,
  by: string,
  app: AppBuildApp = 'DUNCIT',
  platform?: AppBuildPlatform | null
): Promise<IStoreListing> {
  const doc = await getStoreListing(app, platform);
  const docs = [doc];
  // A save that names no platform means what it always meant: both stores.
  if (!platform) docs.push(...(await StoreListingModel.find({ app: 'DUNCIT' })));
  for (const listing of docs) {
    applyListingInput(listing, input);
    await assertOwnContent(listing, app);
    listing.updated_by = by;
  }
  for (const listing of docs) await listing.save();
  logs.server.warn('appBuild', 'storeListingSaved', { by, app, platform: platform ?? '' });
  await recordMobileAudit({
    app,
    platform: platform ?? null,
    action: 'LISTING_SAVED',
    summary: Object.keys(input).join(', '),
    actor: by,
  });
  return doc;
}

/** What the portal renders. The demo password never leaves the server: only whether there is one. */
export function pubStoreListing(doc: IStoreListing) {
  return {
    locale: doc.locale || 'en-US',
    name: doc.name,
    subtitle: doc.subtitle,
    short_description: doc.short_description,
    description: doc.description,
    keywords: doc.keywords,
    whats_new: doc.whats_new,
    promotional_text: doc.promotional_text,
    copyright: doc.copyright,
    primary_category: doc.primary_category,
    privacy_policy_url: doc.privacy_policy_url,
    support_url: doc.support_url,
    marketing_url: doc.marketing_url,
    contact_email: doc.contact_email,
    contact_phone: doc.contact_phone,
    review_first_name: doc.review_first_name,
    review_last_name: doc.review_last_name,
    demo_account_name: doc.demo_account_name,
    demo_account_password: '',
    has_demo_password: Boolean(doc.demo_account_password),
    demo_account_required: doc.demo_account_required,
    review_notes: doc.review_notes,
    iphone_screenshots: doc.iphone_screenshots ?? [],
    ipad_screenshots: doc.ipad_screenshots ?? [],
    android_phone_screenshots: doc.android_phone_screenshots ?? [],
    android_tablet_7_screenshots: doc.android_tablet_7_screenshots ?? [],
    android_tablet_10_screenshots: doc.android_tablet_10_screenshots ?? [],
    website_screenshots: doc.website_screenshots ?? [],
    android_feature_graphic: doc.android_feature_graphic,
    android_icon: doc.android_icon,
    updated_by: doc.updated_by,
    updated_at: doc.updated_at?.toISOString() ?? null,
  };
}

/** Apple's top-level iOS categories, or nothing until the key is configured. */
export async function appStoreCategories(app: AppBuildApp = 'DUNCIT'): Promise<string[]> {
  const config = await readAscConfig(app);
  if (!config) return [];
  return listCategories(ascToken(config.creds));
}

const missing = (store: string, fields: string[]) =>
  badInput(
    `Store Listing is missing what ${store} needs: ${fields.join(', ')}. Fill it in Tech → Mobile Applications → Store Listing.`
  );

/** What App Review needs that is still empty. iPad screenshots only for an app that runs on iPad. */
export function appleListingGaps(doc: IStoreListing, supportsTablet: boolean): string[] {
  const gaps: string[] = [];
  const need = (field: keyof IStoreListing, label: string) => {
    if (!String(doc[field] ?? '').trim()) gaps.push(label);
  };
  need('name', 'name');
  need('description', 'description');
  need('privacy_policy_url', 'privacy policy URL');
  need('support_url', 'support URL');
  need('copyright', 'copyright');
  need('primary_category', 'primary category');
  need('contact_email', 'contact email');
  need('contact_phone', 'contact phone');
  need('review_first_name', 'review contact first name');
  need('review_last_name', 'review contact last name');
  if ((doc.iphone_screenshots ?? []).length === 0) gaps.push('iPhone screenshots');
  if (supportsTablet && (doc.ipad_screenshots ?? []).length === 0) gaps.push('iPad screenshots');
  if (doc.demo_account_required && (!doc.demo_account_name || !doc.demo_account_password)) {
    gaps.push('demo account (or untick "App Review needs a demo account")');
  }
  return gaps;
}

/** Everything App Review needs, or the list of what is still empty. */
export function requireAppleListing(doc: IStoreListing, supportsTablet = true): IStoreListing {
  const gaps = appleListingGaps(doc, supportsTablet);
  if (gaps.length) throw missing('the App Store', gaps);
  if (URL_LIKE.test(doc.copyright)) throw badInput(COPYRIGHT_NO_URL);
  return doc;
}

/** What a Play production release needs that is still empty. */
export function playListingGaps(doc: IStoreListing): string[] {
  const gaps: string[] = [];
  if (!doc.name) gaps.push('name');
  if (!doc.short_description) gaps.push('short description');
  if (!doc.description) gaps.push('description');
  if (!doc.contact_email) gaps.push('contact email');
  if ((doc.android_phone_screenshots ?? []).length < 2) gaps.push('at least 2 Android phone screenshots');
  if (!doc.android_feature_graphic) gaps.push('feature graphic');
  if (!doc.android_icon) gaps.push('app icon');
  return gaps;
}

/** Everything a Play production release needs, or the list of what is still empty. */
export function requirePlayListing(doc: IStoreListing): IStoreListing {
  const gaps = playListingGaps(doc);
  if (gaps.length) throw missing('Google Play', gaps);
  return doc;
}
