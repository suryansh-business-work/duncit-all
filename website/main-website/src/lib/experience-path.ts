import { trimSlashes } from './short-link';

/**
 * Addresses of a campaign's page (/campaign/<slug>) and an occasion's
 * (/occasion/<slug>), and what a preview of either may be framed by.
 *
 * Every slug is drawn by one built page per kind, which the HTML server
 * (server/main.ts) serves at the page's own address with that page's card, or a
 * 404 once the API says there is no such page.
 */

export type ExperienceKind = 'CAMPAIGN' | 'OCCASION';

export interface ExperiencePage {
  kind: ExperienceKind;
  slug: string;
  /** The built page it is drawn by. */
  shell: string;
  /** Its own address. */
  path: string;
}

const KINDS: Readonly<Record<string, ExperienceKind>> = { campaign: 'CAMPAIGN', occasion: 'OCCASION' };

/** The slugs the API takes: lowercase words and digits joined by single dashes. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The page an address names; null for any other address, the shells' own included. */
export function experiencePageFrom(pathname: string): ExperiencePage | null {
  const [folder, slug, ...rest] = trimSlashes(pathname).split('/');
  const kind = Object.hasOwn(KINDS, folder) ? KINDS[folder] : null;
  if (!kind || !slug || rest.length > 0 || !SLUG.test(slug)) return null;
  return { kind, slug, shell: `/${folder}`, path: `/${folder}/${slug}` };
}

/** Anything under the two folders: what is not a page there is a 404, never a shell with nothing in it. */
export const isExperienceArea = (pathname: string): boolean => Object.hasOwn(KINDS, trimSlashes(pathname).split('/', 1)[0]);

/** A request that carries a preview's token. */
export const isPreviewRequest = (search: string): boolean => Boolean(new URLSearchParams(search).get('wx_preview'));

const CONSOLES = ['https://marketing.duncit.com', 'https://staging.marketing.duncit.com'];
const LOCAL_CONSOLE = 'http://localhost:2015';

/** Who may frame a preview: the Marketing console, and the local one outside production. */
export const previewFrameAncestors = (production: boolean): string =>
  ['frame-ancestors', "'self'", ...CONSOLES, ...(production ? [] : [LOCAL_CONSOLE])].join(' ');
