/**
 * How one of Duncit's profiles is drawn in the websites' "Follow Duncit" row:
 * the same for the build-time render (SocialLinks.astro) and the browser
 * refresh (./social-links-dom), so the two can never disagree.
 *
 * Browser-safe and translator-free: the page's words arrive as a
 * `SocialLinksCopy` built on the server (./social-accounts `socialLinksCopy`).
 */
import type { BrandSocialLink, BrandSocialPlatform } from '@duncit/utils';

/** Each network's Font Awesome brand mark (the sites load Font Awesome 6.5.2). */
export const BRAND_SOCIAL_ICONS: Readonly<Record<BrandSocialPlatform, string>> = {
  FACEBOOK: 'fa-facebook-f',
  INSTAGRAM: 'fa-instagram',
  YOUTUBE: 'fa-youtube',
  THREADS: 'fa-threads',
  X: 'fa-x-twitter',
  SNAPCHAT: 'fa-snapchat',
  LINKEDIN: 'fa-linkedin-in',
  WHATSAPP: 'fa-whatsapp',
  TELEGRAM: 'fa-telegram',
  PINTEREST: 'fa-pinterest-p',
};

/** A network's accessible name ("Instagram (opens in a new tab)") and default hover text. */
export interface SocialLinkCopy {
  label: string;
  tooltip: string;
}

export type SocialLinksCopy = Partial<Record<BrandSocialPlatform, SocialLinkCopy>>;

export interface SocialLinkView {
  href: string;
  /** The `<i>` classes. */
  icon: string;
  /** The accessible name. */
  label: string;
  /** The hover text: Marketing's words, else the default "Follow Duncit on …". */
  title: string;
}

export function socialLinkView(link: BrandSocialLink, copy: SocialLinksCopy): SocialLinkView {
  const words = copy[link.platform];
  return {
    href: link.url,
    icon: `fa-brands ${BRAND_SOCIAL_ICONS[link.platform]}`,
    label: words?.label ?? link.platform,
    title: link.tooltip.trim() || words?.tooltip || link.platform,
  };
}
