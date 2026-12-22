import * as listings from './ascListing.gateway';
import { upsertReviewDetail } from './ascReview.gateway';
import { syncScreenshotSet } from './ascScreenshots.gateway';
import { openDemoPassword } from './storeListing.secret';
import type { IStoreListing } from './storeListing.model';
import { fetchStoreAssets } from './storeAssets';

/**
 * The App Store listing's two halves, written the same way by an App Store
 * release and by Store Listing's "Send to the App Store": the app-level record
 * (name, subtitle, privacy policy, category) and the version-level one
 * (description, keywords, URLs, screenshots, review contact).
 */

/** The Store Listing in the shape App Store Connect takes. The demo password is opened only here. */
export function appleListingOf(doc: IStoreListing): listings.AppleListing {
  return {
    locale: doc.locale || 'en-US',
    name: doc.name,
    subtitle: doc.subtitle,
    privacyPolicyUrl: doc.privacy_policy_url,
    primaryCategory: doc.primary_category,
    copyright: doc.copyright,
    description: doc.description,
    keywords: doc.keywords,
    whatsNew: doc.whats_new,
    promotionalText: doc.promotional_text,
    supportUrl: doc.support_url,
    marketingUrl: doc.marketing_url,
    review: {
      contactFirstName: doc.review_first_name,
      contactLastName: doc.review_last_name,
      contactEmail: doc.contact_email,
      contactPhone: doc.contact_phone,
      demoAccountName: doc.demo_account_name,
      demoAccountPassword: openDemoPassword(doc.demo_account_password),
      demoAccountRequired: doc.demo_account_required,
      notes: doc.review_notes,
    },
  };
}

/** Name, subtitle, privacy policy and category on one app-info record. */
export async function writeAppleAppInfo(token: string, appInfoId: string, listing: listings.AppleListing): Promise<void> {
  await listings.upsertAppInfoLocalization(token, appInfoId, listing);
  await listings.setPrimaryCategory(token, appInfoId, listing.primaryCategory);
}

/** Description, keywords, URLs, screenshots and the review contact on one open version. */
export async function writeAppleVersionListing(
  token: string,
  version: listings.EnsuredVersion,
  doc: IStoreListing,
  listing: listings.AppleListing
): Promise<void> {
  // Apple refuses "What's New" on an app's first version; the field stays on the listing for the next one.
  const copy = version.first ? { ...listing, whatsNew: '' } : listing;
  const localizationId = await listings.upsertVersionLocalization(token, version.id, copy);
  await syncScreenshotSet(token, localizationId, 'APP_IPHONE_67', await fetchStoreAssets(doc.iphone_screenshots));
  if (doc.ipad_screenshots.length > 0) {
    await syncScreenshotSet(token, localizationId, 'APP_IPAD_PRO_3GEN_129', await fetchStoreAssets(doc.ipad_screenshots));
  }
  await upsertReviewDetail(token, version.id, listing.review);
}
