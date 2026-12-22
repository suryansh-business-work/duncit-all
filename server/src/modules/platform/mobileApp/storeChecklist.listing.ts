import type { IStoreListing } from '@modules/platform/appBuild/storeListing.model';
import { isEmailAddress } from '@utils/email';
import { block, pass, warn, type ReleaseCheck } from './releaseCheck';

/**
 * The parts of the pre-flight check that read only the Store Listing the
 * operator typed: which fields are still empty, which are malformed. Pure, so
 * the portal, the push and the MCP tool all get the same answer.
 */

// The same rule as PHONE_E164 in @duncit/regex; the server imports no @duncit package.
const PHONE_E164 = /^\+[1-9]\d{6,14}$/;

/** A phone number as typed — spaces, dashes and brackets allowed — reduced to +<country code><number>. */
export const normalizedPhone = (value: string): string => value.replace(/[\s\-().]/g, '');

export const isInternationalPhone = (value: string): boolean => PHONE_E164.test(normalizedPhone(value));

const blank = (value: unknown): boolean => !String(value ?? '').trim();

const isHttps = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const listingFix = (tab: string, what: string): string => `Open Store Listing → ${tab}, fill in ${what} and save.`;

/** PASS when nothing is missing, otherwise one BLOCK that names every missing field. */
function required(key: string, tab: string, missing: string[]): ReleaseCheck {
  return missing.length === 0
    ? pass(key)
    : block(key, `Still empty: ${missing.join(', ')}.`, listingFix(tab, missing.join(', ')));
}

const emptyOf = (doc: IStoreListing, fields: [keyof IStoreListing, string][]): string[] =>
  fields.filter(([field]) => blank(doc[field])).map(([, label]) => label);

function privacyCheck(key: string, doc: IStoreListing): ReleaseCheck {
  if (blank(doc.privacy_policy_url)) {
    return block(key, 'There is no privacy policy URL.', listingFix('Text', 'the privacy policy URL (an https link)'));
  }
  return isHttps(doc.privacy_policy_url)
    ? pass(key)
    : block(key, 'The privacy policy URL is not an https link.', listingFix('Text', 'the privacy policy URL as an https link'));
}

/** The App Store text, links, screenshots and App Review details. */
export function iosListingItems(doc: IStoreListing, supportsTablet: boolean): ReleaseCheck[] {
  const missingScreens = [
    ...((doc.iphone_screenshots ?? []).length === 0 ? ['iPhone 6.7-inch screenshots'] : []),
    ...(supportsTablet && (doc.ipad_screenshots ?? []).length === 0 ? ['iPad 12.9-inch screenshots'] : []),
  ];
  return [
    required(
      'ios_text',
      'Text',
      emptyOf(doc, [
        ['name', 'name'],
        ['description', 'description'],
        ['keywords', 'keywords'],
        ['support_url', 'support URL'],
        ['copyright', 'copyright'],
        ['primary_category', 'primary category'],
      ])
    ),
    blank(doc.promotional_text)
      ? warn('ios_promo', 'There is no promotional text.', listingFix('Text', 'the promotional text (optional, shown above the description)'))
      : pass('ios_promo'),
    blank(doc.marketing_url)
      ? warn('ios_marketing_url', 'There is no marketing URL.', listingFix('Text', 'the marketing URL (optional)'))
      : pass('ios_marketing_url'),
    required('ios_screens', 'Screenshots', missingScreens),
    privacyCheck('ios_privacy', doc),
    iosReviewContact(doc),
    iosReviewLogin(doc),
  ];
}

function iosReviewContact(doc: IStoreListing): ReleaseCheck {
  const problems = emptyOf(doc, [
    ['review_first_name', 'contact first name'],
    ['review_last_name', 'contact last name'],
  ]);
  if (blank(doc.contact_phone)) problems.push('contact phone');
  else if (!isInternationalPhone(doc.contact_phone)) problems.push('contact phone (write it as +<country code><number>, for example +919876543210)');
  if (blank(doc.contact_email)) problems.push('contact email');
  else if (!isEmailAddress(doc.contact_email)) problems.push('contact email (not a valid address)');
  return required('ios_review_contact', 'Review', problems);
}

function iosReviewLogin(doc: IStoreListing): ReleaseCheck {
  if (!doc.demo_account_required) return pass('ios_review_login', 'App Review does not need to sign in.');
  const missing = [...(blank(doc.demo_account_name) ? ['demo user name'] : []), ...(doc.demo_account_password ? [] : ['demo password'])];
  return required('ios_review_login', 'Review', missing);
}

/** The Google Play text, graphics and links. */
export function androidListingItems(doc: IStoreListing): ReleaseCheck[] {
  return [
    pass('android_language', doc.locale || 'en-US'),
    required(
      'android_text',
      'Text',
      emptyOf(doc, [
        ['name', 'name'],
        ['short_description', 'short description'],
        ['description', 'description'],
        ['contact_email', 'contact email'],
      ])
    ),
    required('android_icon', 'Screenshots', blank(doc.android_icon) ? ['app icon (512×512)'] : []),
    required('android_feature_graphic', 'Screenshots', blank(doc.android_feature_graphic) ? ['feature graphic (1024×500)'] : []),
    required('android_screens', 'Screenshots', (doc.android_phone_screenshots ?? []).length < 2 ? ['at least 2 phone screenshots'] : []),
    privacyCheck('android_privacy', doc),
  ];
}
