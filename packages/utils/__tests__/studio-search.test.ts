import { describe, expect, it } from 'vitest';
import { STUDIO_MENU_BUNDLE, flattenCatalogue, MWEB_BUNDLE } from '@duncit/i18n';
import {
  normalizeStudioQuery,
  pushRecentStudioId,
  recentStudioEntries,
  searchStudio,
  studioSearchEntries,
  studioSearchId,
} from '../src/studio-search';

const COPY: Record<string, string> = { ...flattenCatalogue(MWEB_BUNDLE), ...flattenCatalogue(STUDIO_MENU_BUNDLE) };
const t = (key: string) => COPY[key] ?? key;
const ALL_ROLES = ['HOST', 'VENUE_OWNER', 'CLUB_ADMIN', 'ECOMM_MANAGER'];
const allStudios = (current: 'VENUE' | 'HOST' | null = null) =>
  studioSearchEntries(['HOST', 'VENUE', 'ECOMM', 'CLUB'], ALL_ROLES, { autoPods: true, current });
const found = (query: string, current: 'VENUE' | 'HOST' | null = null) =>
  searchStudio(allStudios(current), query, t).map((entry) => `${entry.mode ?? 'shared'}:${entry.item.key}`);

describe('studioSearchEntries', () => {
  it('lists the current studio first, then the others, then Help, Gig Jobs and Earn', () => {
    const entries = allStudios('VENUE');
    expect(entries[0]).toMatchObject({ mode: 'VENUE', item: { key: 'dashboard' } });
    expect(entries.at(-1)).toMatchObject({ mode: null, item: { key: 'earn' } });
  });

  it('lists a page several studios share once, under the first studio that has it', () => {
    const withdrawals = allStudios('HOST').filter((entry) => entry.item.key === 'withdrawal');
    expect(withdrawals).toHaveLength(1);
    expect(withdrawals[0]?.mode).toBe('HOST');
  });

  it('drops an option whose Studio flag is off, and finds a shared page under the next studio that shows it', () => {
    const entries = studioSearchEntries(['HOST', 'VENUE'], ALL_ROLES, {
      autoPods: true,
      current: 'HOST',
      flags: [
        { key: 'studio_venue_food_menu', enabled: false },
        { key: 'studio_host_withdrawal', enabled: false },
      ],
    });
    const ids = entries.map((entry) => `${entry.mode ?? 'shared'}:${entry.item.key}`);
    expect(ids).not.toContain('VENUE:food-menu');
    expect(ids).toContain('VENUE:food-orders');
    expect(ids).not.toContain('HOST:withdrawal');
    expect(ids).toContain('VENUE:withdrawal');
  });

  it('only searches the studios the person holds', () => {
    const hostOnly = studioSearchEntries(['HOST', 'VENUE'], ['HOST'], { autoPods: true });
    expect(new Set(hostOnly.map((entry) => entry.mode))).toEqual(new Set(['HOST', null]));
  });
});

describe('searchStudio', () => {
  it('finds the synonyms the brief names', () => {
    expect(found('payout')).toContain('HOST:withdrawal');
    expect(found('payment')).toContain('HOST:withdrawal');
    expect(found('dishes')).toEqual(['VENUE:food-menu']);
    expect(found('holiday')[0]).toBe('VENUE:leaves');
    expect(found('closed')).toContain('VENUE:leaves');
    expect(found('price')).toEqual(expect.arrayContaining(['VENUE:fees', 'VENUE:price-rules']));
    expect(found('poster')).toEqual(expect.arrayContaining(['HOST:banners', 'VENUE:banners']));
    expect(found('gig')).toEqual(expect.arrayContaining(['shared:gigs-browse', 'shared:gigs-post', 'shared:gigs-mine']));
    expect(found('job')).toContain('shared:gigs-browse');
    expect(found('draft')[0]).toBe('HOST:drafts');
  });

  it('ranks a title match above a search-word match and a hint match', () => {
    // "Food Orders" is a title; "orders" is also a search word of Brand Orders' neighbours.
    expect(found('food orders')[0]).toBe('VENUE:food-orders');
    expect(found('withdrawal')[0]).toBe('HOST:withdrawal');
  });

  it('keeps ties in index order, so the current studio’s page comes first', () => {
    expect(found('dashboard', 'VENUE')[0]).toBe('VENUE:dashboard');
    expect(found('dashboard', 'HOST')[0]).toBe('HOST:dashboard');
  });

  it('ignores case, accents and punctuation, and matches nothing for an empty query', () => {
    expect(found('  FÉES & ')).toEqual(found('fees'));
    expect(found('')).toEqual([]);
    expect(found('   ')).toEqual([]);
  });

  it('stops at the limit and says nothing about pages that do not exist', () => {
    expect(searchStudio(allStudios(), 'a', t, 3)).toHaveLength(3);
    expect(found('zzzz-not-a-page')).toEqual([]);
  });
});

describe('normalizeStudioQuery', () => {
  it('folds case, accents and runs of punctuation', () => {
    expect(normalizeStudioQuery(' Leaves  &  Holidays! ')).toBe('leaves holidays');
    expect(normalizeStudioQuery('Café')).toBe('cafe');
  });
});

describe('recent items', () => {
  it('keeps the newest first, without repeats, up to the limit', () => {
    expect(pushRecentStudioId(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(pushRecentStudioId(['a', 'b'], 'c', 2)).toEqual(['c', 'a']);
    expect(pushRecentStudioId([], 'a')).toEqual(['a']);
  });

  it('turns stored ids back into entries and drops ids that no longer name a page', () => {
    const entries = allStudios('VENUE');
    const fees = entries.find((entry) => entry.item.key === 'fees');
    if (!fees) throw new Error('Fees & Minimum Spend is missing from the index');
    const id = studioSearchId(fees);
    expect(id).toBe('VENUE:fees');
    expect(recentStudioEntries(entries, ['gone:page', id])).toEqual([fees]);
  });
});
