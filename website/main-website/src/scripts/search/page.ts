/**
 * The search page's behaviour: read the search from the address, ask the API,
 * draw the categories, and keep the address in step as the visitor searches and
 * filters, so every view has a link and Back works.
 */
import { readJson } from '@duncit/brand/widgets/dom';
import { matchPages, type SearchablePage } from '@duncit/utils';
import { MIN_SEARCH_CHARS, queryFromSlug, searchPath, searchSlug, searchTextFrom } from '../../lib/search-path';
import { SEARCH_KINDS, type SearchCopy, type SearchKind } from '../../lib/search-page';
import { searchWebsite, type SearchGroup, type SearchResult } from './api';
import { fill, filterButtons, groupSection, node, pagesSection } from './view';

const PAGE_LIMIT = 6;
const POPULAR_LIMIT = 8;

interface Parts {
  form: HTMLFormElement;
  input: HTMLInputElement;
  status: HTMLElement;
  filters: HTMLElement;
  results: HTMLElement;
}

interface Config {
  url: string;
  copy: SearchCopy;
  pages: SearchablePage[];
}

const part = <T extends Element>(root: HTMLElement, name: string): T => root.querySelector(`[data-search-${name}]`) as T;

/** The category `?in=` names, when it is one. */
const kindFrom = (search: string): SearchKind | null => {
  const asked = (new URLSearchParams(search).get('in') ?? '').toUpperCase();
  return SEARCH_KINDS.find((kind) => kind === asked) ?? null;
};

export function mountSearch(root: HTMLElement): void {
  const config: Config = {
    // All three are written by pages/search.astro.
    url: root.dataset.graphqlUrl as string,
    copy: readJson<SearchCopy>(root.dataset.copy),
    pages: readJson<SearchablePage[]>(root.dataset.pages),
  };
  const parts: Parts = {
    form: part(root, 'form'),
    input: part(root, 'input'),
    status: part(root, 'status'),
    filters: part(root, 'filters'),
    results: part(root, 'results'),
  };
  const view = createView(parts, config);

  const showAddress = () => {
    const query = searchTextFrom(window.location.pathname, window.location.search);
    parts.input.value = query;
    view.show(query, kindFrom(window.location.search));
  };

  const go = (query: string, kind: SearchKind | null) => {
    const suffix = kind ? `?in=${kind.toLowerCase()}` : '';
    window.history.pushState(null, '', `${searchPath(query)}${suffix}`);
    view.show(queryFromSlug(searchSlug(query)), kind);
  };

  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    go(parts.input.value, null);
  });
  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-kind]');
    if (!button) return;
    const current = searchTextFrom(window.location.pathname, window.location.search);
    go(current, kindFrom(`?in=${button.dataset.kind}`));
  });
  window.addEventListener('popstate', showAddress);
  showAddress();
}

/** Draws one search; a slower answer to an earlier one is ignored. */
function createView(parts: Parts, config: Config) {
  const { copy, pages, url } = config;
  let latest = 0;
  let overview: { query: string; result: SearchResult } | null = null;

  const clear = (status: string) => {
    parts.status.textContent = status;
    parts.filters.replaceChildren();
    parts.results.replaceChildren();
  };

  const read = async (query: string, kind: SearchKind | null) => {
    if (overview?.query !== query) overview = { query, result: await searchWebsite(url, query) };
    const all = overview.result;
    const one = kind && kind !== 'PAGES' ? await searchWebsite(url, query, kind) : null;
    return { all, one };
  };

  const draw = (query: string, kind: SearchKind | null, all: SearchResult, one: SearchResult | null) => {
    const found = matchPages(pages, query, PAGE_LIMIT);
    const counts = new Map<SearchKind, number>(found.length > 0 ? [['PAGES', found.length]] : []);
    for (const group of all.groups) counts.set(group.kind, group.total);
    const total = found.length + all.total;
    const failed = (one ?? all).failed.map((name) => copy.kinds[name]).join(', ');
    const sentence = total > 0 ? fill(copy.results, { count: total, query }) : fill(copy.none, { query });
    parts.status.textContent = failed ? `${sentence} ${fill(copy.partial, { categories: failed })}` : sentence;
    parts.filters.replaceChildren(...filterButtons(counts, kind, copy));

    const groups: SearchGroup[] = one ? one.groups : all.groups.filter((group) => !kind || group.kind === kind);
    const blocks = groups.map((group) => groupSection(group, copy, !kind));
    if (found.length > 0 && (!kind || kind === 'PAGES')) blocks.unshift(pagesSection(found, copy));
    parts.results.replaceChildren(...blocks);
  };

  const fail = (query: string, kind: SearchKind | null, error: unknown) => {
    console.error('website search failed', { error });
    clear(copy.error);
    const retry = node('button', 'form-submit mt-4', copy.retry);
    retry.type = 'button';
    retry.addEventListener('click', () => show(query, kind));
    parts.results.replaceChildren(retry);
  };

  function show(query: string, kind: SearchKind | null): void {
    const turn = ++latest;
    document.title = query ? fill(copy.pageTitle, { query }) : document.title;
    if (query.length < MIN_SEARCH_CHARS) {
      clear(query ? copy.short : copy.popular);
      if (!query) {
        parts.results.replaceChildren(pagesSection(pages.slice(0, POPULAR_LIMIT), copy));
        parts.input.focus();
      }
      return;
    }
    clear(copy.loading);
    read(query, kind).then(
      ({ all, one }) => {
        if (turn === latest) draw(query, kind, all, one);
      },
      (error: unknown) => {
        if (turn === latest) fail(query, kind, error);
      }
    );
  }

  return { show };
}
