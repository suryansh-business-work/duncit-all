/**
 * What the built search page hands its script: the pages of the Duncit
 * websites (they are no record on the server, so they are matched here) and
 * every sentence the results are written with.
 */
import type { SearchablePage } from '@duncit/utils';

type Translate = (key: string, options?: { vars?: Record<string, string> }) => string;

export interface SiteAddresses {
  partnersSiteUrl: string;
  earnwithUrl: string;
  adsSiteUrl: string;
  mwebUrl: string;
}

/** A page's translation key and where it is; `site` pages live on another Duncit website. */
const PAGES: readonly { key: string; path: string; site?: keyof SiteAddresses }[] = [
  { key: 'about', path: '/about' },
  { key: 'apps', path: '/apps' },
  { key: 'blog', path: '/blog' },
  { key: 'careers', path: '/careers' },
  { key: 'community', path: '/community' },
  { key: 'contact', path: '/contact' },
  { key: 'faq', path: '/faq' },
  { key: 'grievance', path: '/grievance' },
  { key: 'guidelines', path: '/guidelines' },
  { key: 'help', path: '/help' },
  { key: 'legal', path: '/legal' },
  { key: 'newsroom', path: '/newsroom' },
  { key: 'policies', path: '/policies' },
  { key: 'safety', path: '/safety/approach' },
  { key: 'solutions', path: '/solutions' },
  { key: 'plans', path: '/solutions/plans' },
  { key: 'partners', path: '/', site: 'partnersSiteUrl' },
  { key: 'earnwith', path: '/', site: 'earnwithUrl' },
  { key: 'ads', path: '/', site: 'adsSiteUrl' },
  { key: 'join', path: '/register', site: 'mwebUrl' },
];

export function searchablePages(t: Translate, addresses: SiteAddresses): SearchablePage[] {
  return PAGES.map(({ key, path, site }) => ({
    label: t(`website.main.search.pages.${key}.title`),
    keywords: t(`website.main.search.pages.${key}.words`).split(',').map((word) => word.trim()),
    path: site ? `${addresses[site].replace(/\/+$/, '')}${path}` : path,
  }));
}

const KINDS = ['PAGES', 'PODS', 'CLUBS', 'VENUES', 'HOSTS', 'PRODUCTS', 'SOLUTIONS', 'FAQS', 'BLOGS', 'NEWS', 'CAREERS', 'POLICIES'] as const;
export type SearchKind = (typeof KINDS)[number];
export const SEARCH_KINDS: readonly SearchKind[] = KINDS;

/** Sentences the script fills in, so their {placeholders} are passed through as written. */
const KEPT = { count: '{count}', query: '{query}', categories: '{categories}' };

export interface SearchCopy {
  loading: string;
  results: string;
  none: string;
  short: string;
  error: string;
  retry: string;
  partial: string;
  all: string;
  viewAll: string;
  showAll: string;
  openFaq: string;
  popular: string;
  pageTitle: string;
  kinds: Record<SearchKind, string>;
}

export function searchCopy(t: Translate): SearchCopy {
  const say = (key: string) => t(`website.main.search.${key}`, { vars: KEPT });
  return {
    loading: say('loading'),
    results: say('results'),
    none: say('none'),
    short: say('short'),
    error: say('error'),
    retry: say('retry'),
    partial: say('partial'),
    all: say('all'),
    viewAll: say('viewAll'),
    showAll: say('showAll'),
    openFaq: say('openFaq'),
    popular: say('popular'),
    pageTitle: say('pageTitle'),
    kinds: Object.fromEntries(KINDS.map((kind) => [kind, say(`kinds.${kind}`)])) as Record<SearchKind, string>,
  };
}
