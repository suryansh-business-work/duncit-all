import { isDuncitUrl } from '../../campaigns/campaignUtm';

/**
 * Where a button may send a visitor: the same website, another Duncit address
 * (short links included), an app store, or a social profile. Anything else goes
 * through a Duncit short link, which carries its own checks and figures.
 */

const STORE_AND_SOCIAL_HOSTS = [
  'play.google.com',
  'apps.apple.com',
  'wa.me',
  'api.whatsapp.com',
  'instagram.com',
  'facebook.com',
  'linkedin.com',
  'youtube.com',
  'youtu.be',
  'x.com',
  'threads.net',
  'threads.com',
] as const;

const onKnownHost = (host: string): boolean => STORE_AND_SOCIAL_HOSTS.some((known) => host === known || host.endsWith(`.${known}`));

/** A path or an anchor on the website the component is on. `//host` would leave it, so it is not one. */
const isOwnPath = (link: string): boolean => /^[/#]/.test(link) && !link.startsWith('//') && !link.startsWith('/\\');

const PHONE_LINK = /^tel:\+?\d{6,15}$/;
const MAIL_LINK = /^mailto:[^\s@?]{1,64}@[^\s@?]{3,190}$/;

/** Why a link is refused, or null when it is fine. */
export async function linkProblem(link: string): Promise<string | null> {
  if (/\s/.test(link) || /[\u0000-\u001f\\]/.test(link)) return 'A link holds no spaces or backslashes.';
  if (isOwnPath(link) || PHONE_LINK.test(link) || MAIL_LINK.test(link)) return null;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return 'Use a path (/contact), an anchor (#pricing) or a full https:// address.';
  }
  if (url.protocol !== 'https:') return 'Only https:// addresses are allowed.';
  if (url.username || url.password) return 'A link never carries a user name or a password.';
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  if (onKnownHost(host) || (await isDuncitUrl(link))) return null;
  return `Links to ${host} are not allowed here. Make a Duncit short link to it (Tools › Links) and use that one.`;
}

export interface WxUtm {
  source: string;
  medium: string;
  campaign: string;
  content: string;
}

/** Tags that the link already carries are kept. */
function withTags(url: URL, utm: WxUtm): void {
  const tags = { utm_source: utm.source, utm_medium: utm.medium, utm_campaign: utm.campaign, utm_content: utm.content };
  for (const [key, value] of Object.entries(tags)) if (value && !url.searchParams.has(key)) url.searchParams.set(key, value);
}

/**
 * A link with the campaign's tags. Paths on the same website and other Duncit
 * pages are tagged; an anchor, a phone number and another company's page are not.
 */
export async function tagged(link: string, utm: WxUtm): Promise<string> {
  if (!utm.campaign || link.startsWith('#') || /^(?:tel|mailto):/.test(link)) return link;
  if (link.startsWith('/')) {
    const base = 'https://site.invalid';
    const url = new URL(link, base);
    withTags(url, utm);
    return url.toString().slice(base.length);
  }
  if (!(await isDuncitUrl(link))) return link;
  const url = new URL(link);
  withTags(url, utm);
  return url.toString();
}
