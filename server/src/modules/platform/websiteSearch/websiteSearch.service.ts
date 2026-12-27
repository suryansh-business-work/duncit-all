import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { clampLimit, searchWords } from './websiteSearch.text';
import { searchPods } from './providers/pods';
import { searchClubs, searchVenues } from './providers/places';
import { searchHosts } from './providers/hosts';
import { searchProducts } from './providers/products';
import { searchBlogs, searchCareers, searchNews, searchSolutions } from './providers/content';
import { searchFaqs, searchPolicies } from './providers/help';
import { WEBSITE_SEARCH_KINDS, type WebsiteSearchKind, type WebsiteSearchProvider } from './websiteSearch.types';

const PROVIDERS: Record<WebsiteSearchKind, WebsiteSearchProvider> = {
  PODS: searchPods,
  CLUBS: searchClubs,
  VENUES: searchVenues,
  HOSTS: searchHosts,
  PRODUCTS: searchProducts,
  SOLUTIONS: searchSolutions,
  FAQS: searchFaqs,
  BLOGS: searchBlogs,
  NEWS: searchNews,
  CAREERS: searchCareers,
  POLICIES: searchPolicies,
};

const trimmed = (url: string) => url.replace(/\/+$/, '');

export const websiteSearchService = {
  /** Every public category holding all the words, or only `kind` when one is being read further. */
  async search(input: { query: string; kind?: WebsiteSearchKind | null; limit?: number | null }) {
    const { query, words } = searchWords(input.query);
    const config = await getUrlConfigs();
    const context = {
      words,
      limit: clampLimit(input.limit),
      urls: {
        websiteUrl: trimmed(config.websiteUrl),
        mwebUrl: trimmed(config.mwebUrl),
        ecommUrl: trimmed(config.ecommUrl),
      },
    };
    const kinds = input.kind ? [input.kind] : [...WEBSITE_SEARCH_KINDS];
    const found = await Promise.allSettled(kinds.map((kind) => PROVIDERS[kind](context)));
    const groups: { kind: WebsiteSearchKind; total: number; hits: unknown[] }[] = [];
    const failed: WebsiteSearchKind[] = [];
    found.forEach((result, index) => {
      const kind = kinds[index];
      if (result.status === 'rejected') {
        // One category failing must not blank the page; the page says which did not answer.
        logs.server.error('websiteSearch', 'provider', { error: result.reason, kind });
        failed.push(kind);
      } else if (result.value.total > 0) {
        groups.push({ kind, total: result.value.total, hits: result.value.hits });
      }
    });
    return { query, total: groups.reduce((sum, group) => sum + group.total, 0), groups, failed };
  },
};
