// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchCopy } from '../../../lib/search-page';
import { mountSearch } from '../page';

// Sentences are their keys, so what is drawn can be told apart; the ones with
// placeholders carry them, as the real bundle does.
const SENTENCES: Record<string, string> = {
  'website.main.search.results': '{count} results for {query}',
  'website.main.search.none': 'none for {query}',
  'website.main.search.partial': 'missing: {categories}',
  'website.main.search.viewAll': 'view all {count}',
  'website.main.search.pageTitle': '{query} — Search',
};
const copy = searchCopy((key) => SENTENCES[key] ?? key.replace('website.main.search.', ''));
const pages = [
  { label: 'Refund policy', keywords: ['refund'], path: '/policies' },
  { label: 'Blog', keywords: ['articles'], path: '/blog' },
];

const hit = (title: string, extra: Record<string, string> = {}) => ({
  id: title,
  title,
  snippet: `about ${title}`,
  url: `https://mweb.duncit.com/${title.toLowerCase().replace(/\s+/g, '-')}`,
  image_url: '',
  place: '',
  starts_at: '',
  ...extra,
});

const overview = {
  total: 9,
  failed: [],
  groups: [
    { kind: 'PODS', total: 8, hits: [hit('Refund Pod', { image_url: 'https://cdn.test/p.jpg', place: 'Gomti', starts_at: '2030-05-04T12:00:00.000Z' })] },
    { kind: 'FAQS', total: 1, hits: [hit('<img src=x onerror=alert(1)>')] },
  ],
};
const onlyPods = { total: 8, failed: [], groups: [{ kind: 'PODS', total: 8, hits: [hit('Refund Pod'), hit('Second Pod')] }] };

let calls: { query: string; kind: string | null; limit: number | null }[] = [];

const answer = (result: unknown) => ({ json: () => Promise.resolve({ data: { websiteSearch: result } }) });

function api(reply: (variables: (typeof calls)[number]) => unknown = (v) => (v.kind ? onlyPods : overview)) {
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: { body: string }) => {
      const { variables } = JSON.parse(init.body);
      calls.push(variables);
      return Promise.resolve(answer(reply(variables)));
    })
  );
}

function mount(path: string) {
  window.history.replaceState(null, '', path);
  document.body.innerHTML = `
    <div data-search-root data-graphql-url="https://api.test/graphql">
      <form data-search-form><input data-search-input /></form>
      <p data-search-status></p>
      <div data-search-filters></div>
      <div data-search-results></div>
    </div>`;
  const root = document.querySelector<HTMLElement>('[data-search-root]')!;
  root.dataset.copy = JSON.stringify(copy);
  root.dataset.pages = JSON.stringify(pages);
  mountSearch(root);
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  return {
    root,
    status: () => $('[data-search-status]').textContent,
    headings: () => [...root.querySelectorAll('h2')].map((h) => h.textContent),
    button: (text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text)!,
    input: () => $<HTMLInputElement>('[data-search-input]'),
    submit: (value: string) => {
      $<HTMLInputElement>('[data-search-input]').value = value;
      $<HTMLFormElement>('[data-search-form]').dispatchEvent(new Event('submit', { cancelable: true }));
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  calls = [];
  document.title = 'Search Duncit';
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('search page', () => {
  it('offers pages and takes the cursor when nothing is searched yet', () => {
    api();
    const page = mount('/search');

    expect(page.status()).toBe('popular');
    expect(page.headings()).toEqual(['kinds.PAGES (2)']);
    expect(document.activeElement).toBe(page.input());
    expect(calls).toEqual([]);
    expect(document.title).toBe('Search Duncit');
  });

  it('draws every category that matched, pages first, from the slug in the address', async () => {
    api();
    const page = mount('/search/refund');
    expect(page.status()).toBe('loading');
    await settle();

    expect(page.input().value).toBe('refund');
    expect(document.title).toBe('refund — Search');
    expect(page.status()).toBe('10 results for refund');
    expect(page.headings()).toEqual(['kinds.PAGES (1)', 'kinds.PODS (8)', 'kinds.FAQS (1)']);
    const pod = page.root.querySelector<HTMLAnchorElement>('a[href="https://mweb.duncit.com/refund-pod"]')!;
    expect(pod.querySelector('img')!.getAttribute('src')).toBe('https://cdn.test/p.jpg');
    expect(pod.textContent).toContain('May');
    expect(pod.textContent).toContain('Gomti');
    // A title is text: markup in it never becomes an element.
    expect(page.root.querySelector('details summary')!.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(page.root.querySelector('details img')).toBeNull();
  });

  it('reads one category further without asking for the overview again', async () => {
    api();
    const page = mount('/search/refund');
    await settle();

    page.button('view all 8').click();
    await settle();

    expect(window.location.pathname + window.location.search).toBe('/search/refund?in=pods');
    expect(page.headings()).toEqual(['kinds.PODS (8)']);
    expect(page.root.textContent).toContain('Second Pod');
    expect(calls).toEqual([
      { query: 'refund', kind: null, limit: null },
      { query: 'refund', kind: 'PODS', limit: 48 },
    ]);
    expect(page.button('kinds.PODS (8)').getAttribute('aria-pressed')).toBe('true');

    page.button('kinds.PAGES (1)').click();
    await settle();
    expect(page.headings()).toEqual(['kinds.PAGES (1)']);
    expect(calls).toHaveLength(2);

    page.button('all').click();
    await settle();
    expect(window.location.search).toBe('');
    expect(page.headings()).toEqual(['kinds.PAGES (1)', 'kinds.PODS (8)', 'kinds.FAQS (1)']);
  });

  it('searches what is submitted under a slug address and follows Back', async () => {
    api();
    const page = mount('/search');

    page.submit('Board  Games!');
    await settle();
    expect(window.location.pathname).toBe('/search/board-games');
    expect(calls.at(-1)).toMatchObject({ query: 'board games' });

    window.history.replaceState(null, '', '/search/refund?in=faqs');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await settle();
    expect(page.input().value).toBe('refund');
    expect(calls.at(-1)).toMatchObject({ query: 'refund', kind: 'FAQS' });
  });

  it('asks for two characters at least', () => {
    api();
    const page = mount('/search/a');

    expect(page.status()).toBe('short');
    expect(page.headings()).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('says when nothing matched and which categories did not answer', async () => {
    api(() => ({ total: 0, failed: ['PODS'], groups: [] }));
    const page = mount('/search/zzz');
    await settle();

    expect(page.status()).toBe('none for zzz missing: kinds.PODS');
    expect(page.root.querySelectorAll('button')).toHaveLength(0);
  });

  it('offers a retry when the search does not answer', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ json: () => Promise.resolve({ errors: [{ message: 'Too many searches' }] }) })));
    const page = mount('/search/refund');
    await settle();

    expect(page.status()).toBe('error');
    expect(logged).toHaveBeenCalledWith('website search failed', { error: new Error('Too many searches') });

    api();
    page.button('retry').click();
    await settle();
    expect(page.status()).toBe('10 results for refund');
  });

  it('keeps the newest search when an older answer arrives late', async () => {
    const waiting: ((value: unknown) => void)[] = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => waiting.push(resolve))));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const page = mount('/search/first');
    page.submit('second');
    page.submit('third');

    waiting[2](answer({ total: 0, failed: [], groups: [] }));
    await settle();
    waiting[0](answer(overview));
    waiting[1]({ json: () => Promise.resolve({}) });
    await settle();

    expect(page.status()).toBe('none for third');
    expect(logged).not.toHaveBeenCalled();
  });
});
