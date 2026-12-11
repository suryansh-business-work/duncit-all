/**
 * The words around Duncit's own social profiles (Marketing → Social Accounts →
 * Profile Links), with every key written out once.
 *
 * The Shared Gates translation check only sees LITERAL `t('key')` strings, so a
 * key built from a platform id would leave the names "unrendered". The Marketing
 * portal, the portal chrome, mWeb, the member app, the CRM app and the websites
 * all call these instead, so a network is named the same everywhere.
 */
export type BrandSocialTranslate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

const PLATFORM_NAMES: Record<string, (t: BrandSocialTranslate) => string> = {
  FACEBOOK: (t) => t('ui.brandSocial.platforms.facebook'),
  INSTAGRAM: (t) => t('ui.brandSocial.platforms.instagram'),
  YOUTUBE: (t) => t('ui.brandSocial.platforms.youtube'),
  THREADS: (t) => t('ui.brandSocial.platforms.threads'),
  X: (t) => t('ui.brandSocial.platforms.x'),
  SNAPCHAT: (t) => t('ui.brandSocial.platforms.snapchat'),
  LINKEDIN: (t) => t('ui.brandSocial.platforms.linkedin'),
  WHATSAPP: (t) => t('ui.brandSocial.platforms.whatsapp'),
  TELEGRAM: (t) => t('ui.brandSocial.platforms.telegram'),
  PINTEREST: (t) => t('ui.brandSocial.platforms.pinterest'),
};

/** A network's name. One this bundle does not know yet (a server ahead of the client) shows its id. */
export function brandSocialName(t: BrandSocialTranslate, platform: string): string {
  return PLATFORM_NAMES[platform]?.(t) ?? platform;
}

/** "Follow Duncit" — the heading over a row of profiles. */
export const brandSocialTitle = (t: BrandSocialTranslate): string => t('ui.brandSocial.title');

/** The hover text: what Marketing wrote, else "Follow Duncit on {name}". */
export function brandSocialTooltip(t: BrandSocialTranslate, platform: string, tooltip?: string | null): string {
  const own = (tooltip ?? '').trim();
  return own || t('ui.brandSocial.followOn', { vars: { name: brandSocialName(t, platform) } });
}

/** The link's accessible name: the network, and that it leaves the page. */
export function brandSocialLinkLabel(t: BrandSocialTranslate, platform: string): string {
  return t('ui.brandSocial.opensInNewTab', { vars: { name: brandSocialName(t, platform) } });
}
