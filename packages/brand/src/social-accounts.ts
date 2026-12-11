/**
 * Duncit's profiles elsewhere, as the websites render them at BUILD time.
 *
 * The list is Marketing's (Marketing → Social Accounts → Profile Links, the
 * public `brandSocialLinks` query). `brandSocialLinksPlugin` fetches it while a
 * site is built and bakes it in as `__DUNCIT_BRAND_SOCIAL_LINKS__`; the footer
 * row (SocialLinks.astro) and the Organization's `sameAs`
 * (SiteStructuredData.astro) both read it here, and the footer refreshes it in
 * the browser afterwards.
 */
import { brandSocialLinkLabel, brandSocialTooltip } from '@duncit/i18n';
import { BRAND_SOCIAL_PLATFORMS, fetchBrandSocialLinks, visibleBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';
import type { SiteTranslate } from './site-i18n';
import type { SocialLinksCopy } from './social-links-view';

/** The compile-time constant the build plugin defines: the server's list, or null when it was unreachable. */
export const BRAND_SOCIAL_LINKS_DEFINE = '__DUNCIT_BRAND_SOCIAL_LINKS__';

declare const __DUNCIT_BRAND_SOCIAL_LINKS__: unknown;

/**
 * THE OFFLINE FALLBACK — the only Duncit handles written down in the websites.
 *
 * Used only when a page is rendered without the server's answer: the build
 * could not reach the API, or the renderer has no build plugin (the CMS site
 * when its own per-request read fails). It equals what the server itself seeds
 * the Marketing setting with on first read, so an offline build looks exactly
 * like an online one until Marketing edits the list. Change handles in the
 * Marketing portal, not here.
 */
export const BRAND_SOCIAL_OFFLINE_FALLBACK: readonly BrandSocialLink[] = [
  { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: '' },
  { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: '' },
  { platform: 'LINKEDIN', url: 'https://linkedin.com/company/duncit', tooltip: '' },
];

/**
 * The profiles a page renders: the server's answer when there is one (an empty
 * list included — Marketing switched every network off), else the offline
 * fallback. `answer` defaults to what the build baked in.
 */
export function bakedBrandSocialLinks(
  answer: unknown = typeof __DUNCIT_BRAND_SOCIAL_LINKS__ === 'undefined' ? null : __DUNCIT_BRAND_SOCIAL_LINKS__,
): BrandSocialLink[] {
  return Array.isArray(answer) ? visibleBrandSocialLinks(answer) : [...BRAND_SOCIAL_OFFLINE_FALLBACK];
}

/** The Organization's `sameAs`: every switched-on profile's address. */
export const brandSocialSameAs = (links: readonly BrandSocialLink[] = bakedBrandSocialLinks()): string[] => links.map((link) => link.url);

/**
 * Every network's accessible name and default hover text in the page's
 * language — all of them, not only the ones shown, so the browser refresh can
 * draw a network Marketing switched on after the build.
 */
export function socialLinksCopy(t: SiteTranslate): SocialLinksCopy {
  const copy: SocialLinksCopy = {};
  for (const platform of BRAND_SOCIAL_PLATFORMS) {
    copy[platform] = { label: brandSocialLinkLabel(t, platform), tooltip: brandSocialTooltip(t, platform) };
  }
  return copy;
}

/**
 * For a renderer that draws per request (the CMS site): ask the server now and
 * fall back like a build does. A blank endpoint (not configured) skips the ask.
 */
export async function readBrandSocialLinks(
  graphqlUrl: string,
  fetchLinks: (graphqlUrl: string) => Promise<BrandSocialLink[] | null> = (url) => fetchBrandSocialLinks(url),
): Promise<BrandSocialLink[]> {
  return bakedBrandSocialLinks(graphqlUrl ? await fetchLinks(graphqlUrl) : null);
}
