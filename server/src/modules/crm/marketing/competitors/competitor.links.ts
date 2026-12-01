import { isInstagramHandle, isSocialHandle } from '@utils/social-handle';
import { LIMITS, type SourceKind } from './competitor.types';

/**
 * A pasted link or handle, told apart: which network it is on and the account
 * it names. Read with URL, and only http(s) is accepted, because a link saved
 * here is later opened by people and fetched by the server.
 */
export interface ParsedLink {
  kind: SourceKind;
  url: string;
  handle: string;
}

interface HostRule {
  kind: SourceKind;
  hosts: readonly string[];
  handle: (url: URL) => string;
}

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

const pathParts = (url: URL): string[] => url.pathname.split('/').filter(Boolean).map(decoded);

const bare = (value: string): string => value.replace(/^@/, '');

/** Paths that are the network's own pages, not an account. */
const NOT_ACCOUNTS = new Set(
  'p reel reels explore stories tv watch results feed home search login signup share sharer sharer.php intent hashtag policies about legal privacy terms help ads business accounts i pin events event photo photo.php story.php permalink.php dialog plugins marketplace gaming groups settings messages notifications compose jobs tos oauth ideas today tr account download developer developers boost'.split(
    ' '
  )
);

/** Parts of a profile that are still the profile. Anything else under an account is one post of it, or somebody else's embed. */
const PROFILE_PARTS = new Set('about videos photos reels tagged with_replies media highlights community followers replies services reviews _saved _created'.split(' '));

/** A script or page file of the network's own: no account ends in one. */
const NETWORK_FILE = /\.(?:php|js)$/i;

const account = (value: string | undefined): string => {
  const name = bare(value ?? '');
  return NOT_ACCOUNTS.has(name.toLowerCase()) || NETWORK_FILE.test(name) ? '' : name;
};

/** The account an address is, or '' when it is something on the account: a post, a reel, a board. */
function profilePart(url: URL): string {
  const [first, second, ...more] = pathParts(url);
  const isProfile = second === undefined || (more.length === 0 && PROFILE_PARTS.has(second.toLowerCase()));
  return isProfile ? account(first) : '';
}

/** youtube.com/@x, /channel/UC…, /c/x and /user/x all name one channel. */
function youtubeHandle(url: URL): string {
  const [first = '', second = ''] = pathParts(url);
  if (first.startsWith('@')) return bare(first) ? first : '';
  if (first === 'channel') return second;
  return (first === 'c' || first === 'user') && second ? `@${bare(second)}` : '';
}

const LINKEDIN_SECTIONS = new Set(['company', 'school', 'showcase', 'in']);

/** linkedin.com/company/x or /in/x; the section is kept because it is part of the address. */
function linkedinHandle(url: URL): string {
  const [section = '', name = ''] = pathParts(url);
  return LINKEDIN_SECTIONS.has(section) && name ? `${section}/${name}` : '';
}

/** facebook.com/pages/Name/123 and /people/Name/123 are told apart by the number; a group by its name, and a post in it is no group. */
function facebookHandle(url: URL): string {
  const [first = '', second = '', third = '', ...more] = pathParts(url);
  if (first === 'profile.php') return url.searchParams.get('id') ?? '';
  if (first === 'pages' || first === 'people') return more.length > 0 ? '' : third || second;
  if (first === 'groups') return more.length > 0 || (third && !PROFILE_PARTS.has(third)) ? '' : second;
  return profilePart(url);
}

/** Telegram's own pages; a joinchat or + link is a private invite, and $ an invoice. */
const TELEGRAM_PAGES = new Set('joinchat share addstickers addemoji addlist proxy socks iv login boost c s'.split(' '));

/** t.me/s/x is the public preview of t.me/x. */
function telegramHandle(url: URL): string {
  const parts = pathParts(url);
  const [name = '', ...more] = parts[0] === 's' ? parts.slice(1) : parts;
  // More after the name is one post of it.
  return more.length > 0 || TELEGRAM_PAGES.has(name) || !isSocialHandle(bare(name)) ? '' : bare(name);
}

/** chat.whatsapp.com/CODE and /invite/CODE are one invite. */
const inviteCode = (url: URL): string => pathParts(url).find((part) => part !== 'invite') ?? '';

const appStoreId = (url: URL): string => /\/id(\d{1,15})/.exec(url.pathname)?.[1] ?? '';

const RULES: readonly HostRule[] = [
  { kind: 'INSTAGRAM', hosts: ['instagram.com'], handle: (url) => profilePart(url).toLowerCase() },
  { kind: 'YOUTUBE', hosts: ['youtube.com', 'youtu.be'], handle: youtubeHandle },
  { kind: 'FACEBOOK', hosts: ['facebook.com', 'fb.com'], handle: facebookHandle },
  { kind: 'THREADS', hosts: ['threads.net', 'threads.com'], handle: (url) => profilePart(url).toLowerCase() },
  { kind: 'X', hosts: ['x.com', 'twitter.com'], handle: profilePart },
  { kind: 'LINKEDIN', hosts: ['linkedin.com'], handle: linkedinHandle },
  { kind: 'PINTEREST', hosts: ['pinterest.com'], handle: profilePart },
  { kind: 'TELEGRAM', hosts: ['t.me', 'telegram.me'], handle: telegramHandle },
  { kind: 'WHATSAPP_GROUP', hosts: ['chat.whatsapp.com'], handle: inviteCode },
  { kind: 'PLAY_STORE', hosts: ['play.google.com'], handle: (url) => (url.pathname.startsWith('/store/apps/details') ? (url.searchParams.get('id') ?? '') : '') },
  { kind: 'APP_STORE', hosts: ['apps.apple.com', 'itunes.apple.com'], handle: appStoreId },
  { kind: 'GOOGLE_PLACE', hosts: ['maps.google.com', 'maps.app.goo.gl', 'g.page'], handle: () => '' },
];

const MAPS: HostRule = { kind: 'GOOGLE_PLACE', hosts: [], handle: () => '' };

const onHost = (hostname: string, host: string): boolean => hostname === host || hostname.endsWith(`.${host}`);

/** Google's own search hosts: google.com, www.google.co.in. A site with google in its name is not one. */
const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com?\.)?[a-z]{2,3}$/;

function ruleFor(url: URL): HostRule | null {
  const hostname = url.hostname.toLowerCase();
  const found = RULES.find((rule) => rule.hosts.some((host) => onHost(hostname, host)));
  if (found) return found;
  const isGoogle = GOOGLE_HOST.test(hostname);
  return isGoogle && url.pathname.startsWith('/maps') ? MAPS : null;
}

const hasScheme = (text: string): boolean => /^[a-z][a-z\d+.-]{0,20}:\/\//i.test(text);

/** The text as an http(s) address; a bare domain gets https. Null for anything else. */
export function asWebUrl(raw: string): URL | null {
  const text = raw.trim();
  if (!text || text.length > LIMITS.link || /\s/.test(text)) return null;
  try {
    const url = new URL(hasScheme(text) ? text : `https://${text}`);
    const isWeb = (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
    // A name ends in letters; a number on its own is read as an address by URL (2024 is 0.0.7.232).
    return isWeb && /\.[a-z][a-z\d-]*$/i.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** The address an account lives at, written one way, so the same account is never saved twice. */
const PROFILE_URL: Partial<Record<SourceKind, (handle: string) => string>> = {
  INSTAGRAM: (handle) => `https://www.instagram.com/${handle}/`,
  YOUTUBE: (handle) => (handle.startsWith('@') ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${handle}`),
  THREADS: (handle) => `https://www.threads.com/@${handle}`,
  X: (handle) => `https://x.com/${handle}`,
  TELEGRAM: (handle) => `https://t.me/${handle}`,
  LINKEDIN: (handle) => `https://www.linkedin.com/${handle}/`,
  PLAY_STORE: (handle) => `https://play.google.com/store/apps/details?id=${encodeURIComponent(handle)}`,
  APP_STORE: (handle) => `https://apps.apple.com/app/id${handle}`,
};

function withoutHash(url: URL): string {
  const copy = new URL(url);
  copy.hash = '';
  return copy.toString();
}

const hostOf = (url: URL): string => url.hostname.toLowerCase().replace(/^www\./, '');

/** A network's account, or null when the address is no account of the wanted kind. */
function accountFrom(url: URL, rule: HostRule, wanted: SourceKind | null): ParsedLink | null {
  if (wanted && wanted !== rule.kind) return null;
  const handle = rule.handle(url);
  if (!handle && rule.kind !== 'GOOGLE_PLACE') return null;
  return { kind: rule.kind, handle, url: handle ? (PROFILE_URL[rule.kind]?.(handle) ?? withoutHash(url)) : withoutHash(url) };
}

/** A page of a site: the whole site at its root, else that one page as a reference. */
function pageFrom(url: URL, wanted: SourceKind | null, networkPage: boolean): ParsedLink | null {
  if (wanted && wanted !== 'WEBSITE' && wanted !== 'REFERENCE') return null;
  const isSite = wanted ? wanted === 'WEBSITE' : url.pathname === '/' && !networkPage;
  return isSite ? { kind: 'WEBSITE', handle: hostOf(url), url: `${url.origin}/` } : { kind: 'REFERENCE', handle: '', url: withoutHash(url) };
}

function fromUrl(url: URL, wanted: SourceKind | null): ParsedLink | null {
  const rule = ruleFor(url);
  const found = rule ? accountFrom(url, rule, wanted) : null;
  return found ?? pageFrom(url, wanted, rule !== null);
}

const CHANNEL_ID = /^UC[\w-]{22}$/;
const STORE_ID = /^\d{1,15}$/;

const HANDLE_RULES: Partial<Record<SourceKind, (name: string) => string>> = {
  INSTAGRAM: (name) => (isInstagramHandle(name) ? name.toLowerCase() : ''),
  YOUTUBE: (name) => {
    if (CHANNEL_ID.test(name)) return name;
    return isSocialHandle(name) ? `@${name}` : '';
  },
  THREADS: (name) => (isInstagramHandle(name) ? name.toLowerCase() : ''),
  X: (name) => (isSocialHandle(name) ? name : ''),
  TELEGRAM: (name) => (isSocialHandle(name) ? name : ''),
  PLAY_STORE: (name) => (isSocialHandle(name) && name.includes('.') ? name : ''),
  APP_STORE: (name) => (STORE_ID.test(name) ? name : ''),
};

/** A handle typed on its own, which only makes sense with a network picked. */
function fromHandle(text: string, kind: SourceKind): ParsedLink | null {
  const handle = HANDLE_RULES[kind]?.(bare(text)) ?? '';
  return handle ? { kind, handle, url: PROFILE_URL[kind]?.(handle) ?? '' } : null;
}

/**
 * What a pasted link or handle points at, or null when it is neither. With
 * `wanted` the answer is of that kind or null; without it the link decides.
 */
export function parseLink(raw: string, wanted: SourceKind | null = null): ParsedLink | null {
  const text = raw.trim();
  const named = wanted && !text.includes('/') ? fromHandle(text, wanted) : null;
  if (named) return named;
  const url = asWebUrl(text);
  return url ? fromUrl(url, wanted) : null;
}

/** What makes two sources the same place: the account, else the address. */
export function sourceKey(link: ParsedLink): string {
  const place = link.handle || link.url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  return `${link.kind}:${place.toLowerCase()}`;
}

/** Networks a page may name as its own account; a shared post or a group invite is not one. */
const ATTACHABLE = new Set<SourceKind>(['INSTAGRAM', 'YOUTUBE', 'FACEBOOK', 'THREADS', 'X', 'LINKEDIN', 'PINTEREST', 'TELEGRAM', 'PLAY_STORE', 'APP_STORE']);

function accountLink(href: string, base: string): ParsedLink | null {
  try {
    const url = new URL(href, base);
    const rule = ruleFor(url);
    const link = rule ? accountFrom(url, rule, null) : null;
    return link && ATTACHABLE.has(link.kind) ? link : null;
  } catch {
    return null;
  }
}

const HREF = /\bhref=["']([^"'#\s]{1,500})["']/gi;

/** The accounts a page links to, each once, in the order it names them. */
export function accountLinks(html: string, base: string, limit = 12): ParsedLink[] {
  const found = new Map<string, ParsedLink>();
  for (const match of html.matchAll(HREF)) {
    if (found.size >= limit) break;
    const link = accountLink(match[1] ?? '', base);
    if (link && !found.has(sourceKey(link))) found.set(sourceKey(link), link);
  }
  return [...found.values()];
}
