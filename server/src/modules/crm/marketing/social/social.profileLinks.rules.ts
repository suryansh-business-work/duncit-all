/**
 * What a valid Duncit profile link is, per network.
 *
 * Mirrors `@duncit/utils`' `brand-social-links.ts` deliberately: server/src
 * imports no `@duncit/*` package (the Docker image ships the server alone), so
 * the list and the rules are kept here too. Keep the two in step — the
 * Marketing form checks with that copy, and this one decides what is saved.
 */

/** Display order — also the `BrandSocialPlatform` GraphQL enum, value for value. */
export const BRAND_SOCIAL_PLATFORMS = [
  'FACEBOOK',
  'INSTAGRAM',
  'YOUTUBE',
  'THREADS',
  'X',
  'SNAPCHAT',
  'LINKEDIN',
  'WHATSAPP',
  'TELEGRAM',
  'PINTEREST',
] as const;

export type BrandSocialPlatform = (typeof BRAND_SOCIAL_PLATFORMS)[number];

/** The sites a network's profile pages live on; a link must be on one, or a subdomain of one. */
export const BRAND_SOCIAL_HOSTS: Readonly<Record<BrandSocialPlatform, readonly string[]>> = {
  FACEBOOK: ['facebook.com', 'fb.com', 'fb.me'],
  INSTAGRAM: ['instagram.com'],
  YOUTUBE: ['youtube.com', 'youtu.be'],
  THREADS: ['threads.net', 'threads.com'],
  X: ['x.com', 'twitter.com'],
  SNAPCHAT: ['snapchat.com'],
  LINKEDIN: ['linkedin.com'],
  WHATSAPP: ['whatsapp.com', 'wa.me'],
  TELEGRAM: ['t.me', 'telegram.me'],
  PINTEREST: ['pinterest.com', 'pin.it'],
};

export const BRAND_SOCIAL_LIMITS = { url: 300, tooltip: 80 } as const;

export type BrandSocialUrlIssue = 'URL_REQUIRED' | 'NOT_HTTPS' | 'WRONG_SITE' | 'URL_TOO_LONG';

function isPlatformHost(platform: BrandSocialPlatform, hostname: string): boolean {
  const host = hostname.toLowerCase();
  return BRAND_SOCIAL_HOSTS[platform].some((site) => host === site || host.endsWith(`.${site}`));
}

function parsedUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/**
 * What is wrong with a platform's link, or null when it may be saved. A link
 * switched on must be a full https:// address on the network's own site; a row
 * switched off may be blank, but a link it keeps is held to the same rules.
 */
export function brandSocialUrlIssue(platform: BrandSocialPlatform, url: string, enabled: boolean): BrandSocialUrlIssue | null {
  const link = url.trim();
  if (link === '') return enabled ? 'URL_REQUIRED' : null;
  if (link.length > BRAND_SOCIAL_LIMITS.url) return 'URL_TOO_LONG';
  const parsed = parsedUrl(link);
  if (parsed?.protocol !== 'https:') return 'NOT_HTTPS';
  return isPlatformHost(platform, parsed.hostname) ? null : 'WRONG_SITE';
}

/** The sentence an API caller (the MCP, an old client) reads when a link is refused. */
export function brandSocialIssueMessage(platform: BrandSocialPlatform, issue: BrandSocialUrlIssue): string {
  switch (issue) {
    case 'URL_REQUIRED':
      return `${platform}: add the profile link before switching it on.`;
    case 'URL_TOO_LONG':
      return `${platform}: keep the link within ${BRAND_SOCIAL_LIMITS.url} characters.`;
    case 'NOT_HTTPS':
      return `${platform}: use the full link, starting with https://.`;
    case 'WRONG_SITE':
      return `${platform}: the link must be on ${BRAND_SOCIAL_HOSTS[platform].join(' or ')}.`;
  }
}
