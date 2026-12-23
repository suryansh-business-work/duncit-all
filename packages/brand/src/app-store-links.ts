/**
 * Where an app store button sends a visitor.
 *
 * duncit.com/android and duncit.com/ios are Marketing short links that open
 * the store listing for the visitor's phone and count the click, so every
 * site's download band uses them once it knows the main website's address
 * (Tech > Environment > Product Domains). Without that address a button keeps
 * the store URL from Admin branding, then the public listing.
 */
import { DUNCIT_ANDROID_APP_URL, DUNCIT_IOS_APP_URL } from './site-branding';

/** The Font Awesome brand icon of each store, and the short link path on the main website. */
const STORES: Readonly<Record<string, { path: string; listing: string }>> = {
  'fa-google-play': { path: 'android', listing: DUNCIT_ANDROID_APP_URL },
  'fa-apple': { path: 'ios', listing: DUNCIT_IOS_APP_URL },
};

/** The link for one store button, or the given URL (possibly empty) for a store this does not know. */
export function appStoreHref(icon: string, url: string | null | undefined, mainSiteUrl: string | null | undefined): string | null | undefined {
  const store = STORES[icon];
  if (!store) return url;
  if (mainSiteUrl) return `${mainSiteUrl.replace(/\/+$/, '')}/${store.path}`;
  return url || store.listing;
}
