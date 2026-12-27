/**
 * The results, built as DOM nodes. Every word that came from the server is set
 * as text, never parsed as markup.
 */
import { railPodWhen } from '@duncit/brand/pod-rail';
import type { SearchablePage } from '@duncit/utils';
import type { SearchCopy, SearchKind } from '../../lib/search-page';
import type { SearchGroup, SearchHit } from './api';

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

export const fill = (template: string, values: Record<string, string | number>): string =>
  Object.entries(values).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), template);

const CARD = 'flex h-full min-w-0 gap-4 rounded-card border border-line bg-surface p-4 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-ink';

function image(url: string): HTMLImageElement {
  const picture = node('img', 'h-20 w-20 shrink-0 rounded-2xl object-cover');
  picture.src = url;
  picture.alt = '';
  picture.loading = 'lazy';
  return picture;
}

function card(hit: SearchHit): HTMLElement {
  const link = node('a', CARD);
  link.href = hit.url;
  if (hit.image_url) link.append(image(hit.image_url));
  const words = node('span', 'flex min-w-0 flex-col gap-1');
  words.append(node('span', 'font-head text-base font-extrabold break-words text-ink', hit.title));
  const when = hit.starts_at ? railPodWhen(hit.starts_at) : '';
  const meta = [when, hit.place].filter(Boolean).join(' · ');
  if (meta) words.append(node('span', 'text-sm font-bold text-primary-ink', meta));
  if (hit.snippet) words.append(node('span', 'line-clamp-3 text-sm text-ink-soft', hit.snippet));
  link.append(words);
  return link;
}

/** A question opens its answer here; the FAQ page is one link away. */
function answer(hit: SearchHit, copy: SearchCopy): HTMLElement {
  const details = node('details', 'rounded-card border border-line bg-surface p-4 shadow-soft');
  details.append(node('summary', 'cursor-pointer font-head font-extrabold text-ink', hit.title));
  details.append(node('p', 'mt-3 text-ink-soft', hit.snippet));
  const link = node('a', 'mt-3 inline-flex min-h-11 items-center font-bold text-primary-ink underline', copy.openFaq);
  link.href = hit.url;
  details.append(link);
  return details;
}

function section(kind: SearchKind, copy: SearchCopy, count: number, items: HTMLElement[]): HTMLElement {
  const block = node('section', 'mt-10');
  const headingId = `search-${kind.toLowerCase()}`;
  block.setAttribute('aria-labelledby', headingId);
  const heading = node('h2', 'headline text-2xl text-ink', `${copy.kinds[kind]} (${count})`);
  heading.id = headingId;
  const list = node('ul', kind === 'FAQS' ? 'mt-4 grid gap-3' : 'mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3');
  for (const item of items) {
    const row = node('li', 'min-w-0');
    row.append(item);
    list.append(row);
  }
  block.append(heading, list);
  return block;
}

export function pagesSection(pages: readonly SearchablePage[], copy: SearchCopy): HTMLElement {
  const links = pages.map((page) => {
    const link = node('a', CARD, page.label);
    link.href = page.path;
    link.classList.add('items-center', 'font-head', 'font-extrabold', 'text-ink');
    return link;
  });
  return section('PAGES', copy, pages.length, links);
}

/** A category's cards, with a way to read the rest of it when only some are shown. */
export function groupSection(group: SearchGroup, copy: SearchCopy, offerAll: boolean): HTMLElement {
  const items = group.hits.map((hit) => (group.kind === 'FAQS' ? answer(hit, copy) : card(hit)));
  const block = section(group.kind, copy, group.total, items);
  if (offerAll && group.total > group.hits.length) {
    const more = node('button', 'mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-full border border-line px-5 font-head text-sm font-bold text-ink hover:border-ink', fill(copy.viewAll, { count: group.total }));
    more.type = 'button';
    more.dataset.kind = group.kind;
    block.append(more);
  }
  return block;
}

/** One toggle per category that matched, and one for all of them. */
export function filterButtons(counts: ReadonlyMap<SearchKind, number>, active: SearchKind | null, copy: SearchCopy): HTMLElement[] {
  const chip = (label: string, kind: string, on: boolean) => {
    const button = node('button', 'inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 font-head text-sm font-bold transition aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-cream border-line bg-surface text-ink', label);
    button.type = 'button';
    button.dataset.kind = kind;
    button.setAttribute('aria-pressed', String(on));
    return button;
  };
  if (counts.size === 0) return [];
  return [
    chip(copy.all, '', active === null),
    ...[...counts].map(([kind, count]) => chip(`${copy.kinds[kind]} (${count})`, kind, active === kind)),
  ];
}
