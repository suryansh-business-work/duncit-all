import type { BrandSocialPlatform } from '@duncit/utils';

/**
 * The Font Awesome 6 brand mark for each of Duncit's networks (render with
 * `<FontAwesome6 name={…} brand />`). Every name is in the installed glyph map's
 * `brands` set. Shared by the settings row and the onboarding survey's links.
 */
export const BRAND_SOCIAL_GLYPHS: Readonly<Record<BrandSocialPlatform, string>> = {
  FACEBOOK: 'facebook',
  INSTAGRAM: 'instagram',
  YOUTUBE: 'youtube',
  THREADS: 'threads',
  X: 'x-twitter',
  SNAPCHAT: 'snapchat',
  LINKEDIN: 'linkedin',
  WHATSAPP: 'whatsapp',
  TELEGRAM: 'telegram',
  PINTEREST: 'pinterest',
};
