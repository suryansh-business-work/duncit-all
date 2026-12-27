import { describe, expect, it } from 'vitest';
import { matchPages } from '@duncit/utils';
import { SEARCH_KINDS, searchCopy, searchablePages } from './search-page';
import { getSiteTranslator } from '@duncit/brand/site-i18n';

// The real bundle, with the server out of reach: every key this page uses must be in it.
const translator = () => getSiteTranslator('http://127.0.0.1:1/graphql');
const addresses = {
  partnersSiteUrl: 'https://partners.duncit.com/',
  earnwithUrl: 'https://earnwith.duncit.com',
  adsSiteUrl: 'https://ads.duncit.com',
  mwebUrl: 'https://mweb.duncit.com',
};

describe('searchablePages', () => {
  it('names every page from the bundle, with full addresses for the other sites', async () => {
    const { t } = await translator();
    const pages = searchablePages(t, addresses);

    expect(pages.filter((page) => page.label.startsWith('website.'))).toEqual([]);
    expect(pages.map((page) => page.path)).toEqual(expect.arrayContaining(['/faq', 'https://partners.duncit.com/', 'https://mweb.duncit.com/register']));
    expect(matchPages(pages, 'refund', 3).map((page) => page.path)).toContain('/policies');
    expect(matchPages(pages, 'advertise', 3)[0].path).toBe('https://ads.duncit.com/');
  });
});

describe('searchCopy', () => {
  it('keeps the placeholders the script fills and names every category', async () => {
    const { t } = await translator();
    const copy = searchCopy(t);

    expect(copy.results).toContain('{count}');
    expect(copy.results).toContain('{query}');
    expect(copy.viewAll).toContain('{count}');
    expect(copy.partial).toContain('{categories}');
    expect(Object.keys(copy.kinds)).toEqual([...SEARCH_KINDS]);
    expect(Object.values(copy.kinds).filter((name) => name.startsWith('website.'))).toEqual([]);
  });
});
