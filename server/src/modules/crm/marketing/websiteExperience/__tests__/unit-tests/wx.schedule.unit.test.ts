jest.mock('@config/url-configs', () => ({
  getUrlConfigs: () => Promise.resolve({ websiteUrl: 'https://duncit.com', mwebUrl: 'https://mweb.duncit.com', partnersUrl: 'https://partners-app.duncit.com', adsUrl: 'https://ads.duncit.com', serverUrl: 'https://server.duncit.com' }),
}));

import { allConflicts, conflictsOf, precedence, type Claim } from '../../shared/wx.conflicts';
import { WxIssues, badInput, invalid, notFound, refused, versionConflict } from '../../shared/wx.errors';
import { dayRange, daysIn } from '../../shared/wx.figures';
import { itemOf, itemsOf, type Drawable } from '../../shared/wx.items';
import { isZone, nextEdge, nextWindow, occasionWindows, openWindow, overlap, readMoment, statusFilter, statusOf, within, type LiveWindow } from '../../shared/wx.schedule';
import { countStatuses, statusCondition } from '../../shared/wx.status';
import { calendarDays } from '../../shared/wx.view';
import { WX_STATUSES, type WxComponent } from '../../shared/wx.types';
import { component, issuesOf } from '../fixtures';

/** When things show, who wins, and what a website is sent. */

const NOW = new Date('2026-12-01T06:00:00Z');
const at = (iso: string): Date => new Date(iso);
const window = (start: string, end: string | null): LiveWindow => ({ starts_at: at(start), ends_at: end ? at(end) : null });
const PAST = window('2026-11-01T00:00:00Z', '2026-11-05T00:00:00Z');
const OPEN = window('2026-11-30T00:00:00Z', '2026-12-05T00:00:00Z');
const FOREVER = window('2026-11-30T00:00:00Z', null);
const AHEAD = window('2026-12-10T00:00:00Z', '2026-12-12T00:00:00Z');

describe('statusOf', () => {
  it.each([
    ['DRAFT', 'DRAFT', []],
    ['ARCHIVED', 'ARCHIVED', [OPEN]],
    ['PAUSED', 'PAUSED', [OPEN]],
    ['LIVE', 'ACTIVE', [OPEN]],
    ['LIVE', 'ACTIVE', [FOREVER]],
    ['LIVE', 'SCHEDULED', [PAST, AHEAD]],
    ['LIVE', 'EXPIRED', [PAST]],
    ['LIVE', 'EXPIRED', []],
  ] as const)('%s reads as %s', (state, status, live_windows) => {
    expect(statusOf({ state, live_windows }, NOW)).toBe(status);
  });

  it('an occasion that was switched off is paused', () => {
    expect(statusOf({ state: 'LIVE', enabled: false, live_windows: [OPEN] }, NOW)).toBe('PAUSED');
  });

  it('starts at its first moment and is over at its last', () => {
    expect(openWindow([window('2026-12-01T06:00:00Z', '2026-12-02T00:00:00Z')], NOW)).not.toBeNull();
    expect(openWindow([window('2026-11-01T06:00:00Z', '2026-12-01T06:00:00Z')], NOW)).toBeNull();
  });

  it('has a rule for the database for every status', () => {
    for (const status of WX_STATUSES) expect(Object.keys(statusFilter(status, NOW)).length).toBeGreaterThan(0);
    expect(statusFilter('DRAFT', NOW)).toEqual({ state: 'DRAFT' });
    expect(statusFilter('ARCHIVED', NOW)).toEqual({ state: 'ARCHIVED' });
  });

  it('is counted', () => {
    expect(countStatuses(['ACTIVE', 'ACTIVE', 'DRAFT'])).toEqual({ draft: 1, scheduled: 0, active: 2, paused: 0, expired: 0, archived: 0 });
  });
});

describe('a table’s status filter', () => {
  const filters = (...list: object[]) => ({ filters: list as never });

  it('becomes the rule behind it', () => {
    expect(statusCondition(filters({ field: 'status', op: 'eq', value: 'DRAFT' }), NOW)).toEqual({ $or: [{ state: 'DRAFT' }] });
    expect(statusCondition(filters({ field: 'status', op: 'in', values: ['DRAFT', 'ARCHIVED'] }), NOW)).toEqual({ $or: [{ state: 'DRAFT' }, { state: 'ARCHIVED' }] });
    expect(statusCondition(filters({ field: 'status', op: 'ne', value: 'DRAFT' }), NOW)).toEqual({ $nor: [{ state: 'DRAFT' }] });
  });

  it('is nothing without a status', () => {
    expect(statusCondition(null, NOW)).toEqual({});
    expect(statusCondition({}, NOW)).toEqual({});
    expect(statusCondition(filters({ field: 'name', op: 'eq', value: 'x' }), NOW)).toEqual({});
    expect(statusCondition(filters({ field: 'status', op: 'eq', value: 'NOPE' }), NOW)).toEqual({});
  });
});

describe('windows', () => {
  it('the next one is the soonest ahead', () => {
    const further = window('2027-01-01T00:00:00Z', null);
    expect(nextWindow([further, AHEAD, PAST], NOW)).toBe(AHEAD);
    expect(nextWindow([PAST], NOW)).toBeNull();
  });

  it('change at the next start or end', () => {
    expect(nextEdge([OPEN, AHEAD, FOREVER], NOW)).toEqual(OPEN.ends_at);
    expect(nextEdge([AHEAD], NOW)).toEqual(AHEAD.starts_at);
    expect(nextEdge([FOREVER, PAST], NOW)).toBeNull();
  });

  it('overlap when they share a moment', () => {
    expect(overlap(OPEN, FOREVER)).toBe(true);
    expect(overlap(FOREVER, OPEN)).toBe(true);
    expect(overlap(PAST, OPEN)).toBe(false);
    expect(overlap(OPEN, PAST)).toBe(false);
    expect(overlap(window('2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z'), window('2026-12-02T00:00:00Z', null))).toBe(false);
  });

  it('are on a calendar they touch', () => {
    const [from, to] = [at('2026-12-01T00:00:00Z'), at('2026-12-31T00:00:00Z')];
    expect(within(OPEN, from, to)).toBe(OPEN);
    expect(within(FOREVER, from, to)).toBe(FOREVER);
    expect(within(PAST, from, to)).toBeNull();
    expect(within(window('2027-01-01T00:00:00Z', null), from, to)).toBeNull();
  });
});

describe('occasionWindows', () => {
  const dates = (over: object) => occasionWindows({ starts_at: null, ends_at: null, timezone: 'Asia/Kolkata', recurrence: 'NONE', windows: [], ...over });
  const christmas = { starts_at: at('2026-12-24T18:30:00Z'), ends_at: at('2026-12-26T18:30:00Z') };

  it('shows once', () => {
    expect(dates(christmas)).toEqual([christmas]);
    expect(dates({ starts_at: christmas.starts_at })).toEqual([]);
    expect(dates({ ends_at: christmas.ends_at, recurrence: 'ANNUAL' })).toEqual([]);
  });

  it('comes back on the same date of its own zone every year', () => {
    const years = dates({ ...christmas, recurrence: 'ANNUAL' });
    expect(years).toHaveLength(16);
    expect(years[1]).toEqual({ starts_at: at('2027-12-24T18:30:00Z'), ends_at: at('2027-12-26T18:30:00Z') });
    expect(years[15].starts_at).toEqual(at('2041-12-24T18:30:00Z'));
  });

  it('keeps midnight at midnight across a clock change', () => {
    const [, next] = dates({ starts_at: at('2026-03-29T00:00:00Z'), ends_at: at('2026-03-30T23:00:00Z'), timezone: 'Europe/London', recurrence: 'ANNUAL' });
    expect(next.starts_at).toEqual(at('2027-03-28T23:00:00Z'));
  });

  it('29 February is the 28th in other years', () => {
    const leap = dates({ starts_at: at('2028-02-28T18:30:00Z'), ends_at: at('2028-02-29T18:29:00Z'), recurrence: 'ANNUAL' });
    expect(leap[1].starts_at).toEqual(at('2029-02-27T18:30:00Z'));
    expect(leap[4].starts_at).toEqual(at('2032-02-28T18:30:00Z'));
    const century = dates({ starts_at: at('2096-02-28T18:30:00Z'), ends_at: at('2096-02-29T18:29:00Z'), recurrence: 'ANNUAL' });
    expect(century[4].starts_at).toEqual(at('2100-02-27T18:30:00Z'));
  });

  it('takes the dates of each year in order', () => {
    const later = { starts_at: at('2027-10-29T00:00:00Z'), ends_at: at('2027-10-31T00:00:00Z') };
    expect(dates({ recurrence: 'CUSTOM', windows: [later, christmas] })).toEqual([christmas, later]);
  });
});

describe('moments', () => {
  it('are kept, cleared or read', () => {
    const issues = new WxIssues();
    expect(readMoment(undefined, NOW, 'x', issues)).toBe(NOW);
    expect(readMoment(null, NOW, 'x', issues)).toBeNull();
    expect(readMoment('', NOW, 'x', issues)).toBeNull();
    expect(readMoment('2026-12-01T06:00:00Z', null, 'x', issues)).toEqual(NOW);
    expect(issues.all).toEqual([]);
  });

  it('that are not one are named', async () => {
    expect(await issuesOf((issues) => readMoment('soon', NOW, 'starts_at', issues))).toMatchObject({ wrong: ['starts_at'] });
  });

  it('a zone is one the clock knows', () => {
    expect(isZone('Asia/Kolkata')).toBe(true);
    expect(isZone('Mars/Base')).toBe(false);
  });
});

describe('days', () => {
  it('are 30 by default, ending today', () => {
    const range = dayRange();
    expect(daysIn(range)).toHaveLength(30);
    expect(dayRange('2026-11-01', '2026-11-03')).toEqual({ from: '2026-11-01', to: '2026-11-03' });
    expect(daysIn({ from: '2026-11-01', to: '2026-11-03' })).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
  });

  it.each([
    ['1 Nov', '2026-11-03', 'from'],
    ['2026-13-40', '2026-11-03', 'from'],
    ['2026-11-01', 'x', 'to'],
    ['2026-11-01', '2026-99-99', 'to'],
    ['2026-11-05', '2026-11-01', 'to'],
    ['2024-01-01', '2026-01-01', 'from'],
  ])('refuses %s to %s', (from, to, field) => expect(() => dayRange(from, to)).toThrow(`${field}:`));

  it('a calendar runs from the first midnight to the last', () => {
    const [from, to] = calendarDays('2026-12-01', '2026-12-02');
    expect(to.getTime() - from.getTime()).toBe(2 * 86_400_000);
    expect(from).toEqual(at('2026-11-30T18:30:00Z'));
    expect(() => calendarDays('x', '2026-12-02')).toThrow('from:');
    expect(() => calendarDays('2026-12-01', '2026-99-02')).toThrow('to:');
    expect(() => calendarDays('2026-12-05', '2026-12-01')).toThrow('to:');
    expect(() => calendarDays('2024-01-01', '2026-01-01')).toThrow('to:');
  });
});

// ---- Who wins

const claim = (over: Partial<Claim> = {}): Claim => ({ kind: 'CAMPAIGN', entity_id: 'a', name: 'A', sites: ['MAIN'], priority: 50, windows: [OPEN], components: [component()], pages: [], ...over });

describe('precedence', () => {
  const one = { kind: 'CAMPAIGN' as const, priority: 50, entity_id: 'a', start: 1 };

  it('is campaigns, then priority, then the later start, then the id', () => {
    expect(precedence(one, { ...one, kind: 'OCCASION' })).toBe(-1);
    expect(precedence({ ...one, kind: 'OCCASION' }, one)).toBe(1);
    expect(precedence(one, { ...one, priority: 80 })).toBeGreaterThan(0);
    expect(precedence(one, { ...one, start: 5 })).toBeGreaterThan(0);
    expect(precedence(one, { ...one, entity_id: 'b' })).toBe(-1);
    expect(precedence({ ...one, entity_id: 'b' }, one)).toBe(1);
  });
});

describe('conflictsOf', () => {
  const other = claim({ entity_id: 'b', name: 'B', priority: 80, components: [component({ id: 'component-2' })] });

  it('finds two that want one place, and says who wins and what to do', () => {
    const [found, ...rest] = conflictsOf(claim(), [other]);
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ severity: 'WARNING', site: 'MAIN', placement: 'TOP_BAR', component_id: 'component-1', other_kind: 'CAMPAIGN', other_id: 'b', other_component_id: 'component-2', winner: 'OTHER' });
    expect(found.reason).toContain('"B" shows, because it has the higher priority');
    expect(found.suggestion).toContain('priorities');
  });

  it('with one priority the later start wins', () => {
    const [found] = conflictsOf(claim({ windows: [window('2026-11-29T00:00:00Z', null)] }), [{ ...other, priority: 50 }]);
    expect(found).toMatchObject({ winner: 'OTHER' });
    expect(found.reason).toContain('the later start');
  });

  it('a campaign comes before an occasion, whatever their priorities', () => {
    const [found] = conflictsOf(claim(), [{ ...other, kind: 'OCCASION', components: [component({ type: 'GREETING_STRIP' })] }]);
    expect(found).toMatchObject({ winner: 'THIS', other_kind: 'OCCASION' });
    expect(found.reason).toContain('campaigns come before occasions');
    expect(found.suggestion).not.toContain('priorities');
  });

  it.each([
    ['another website', { sites: ['ADS'] as const }],
    ['another time', { windows: [PAST] }],
    ['another device', { components: [component({ devices: ['MOBILE'] })] }],
    ['a component that is off', { components: [component({ enabled: false })] }],
    ['another page', { components: [component({ pages: ['/about'] })] }],
    ['another place', { components: [component({ type: 'STICKY_BOTTOM_BAR', placement: 'STICKY_BOTTOM' })] }],
    ['a place that shows beside anything', { components: [component({ type: 'INLINE_BANNER', placement: 'INLINE_PRIMARY' })] }],
    ['itself', { entity_id: 'a' }],
  ])('does not find %s', (_what, over) => {
    const mine = claim({ components: [component({ devices: ['DESKTOP'], pages: ['/blog/*'] })] });
    expect(conflictsOf(mine, [{ ...other, ...over }])).toEqual([]);
  });

  it('a page one of them leaves out is not shared', () => {
    const mine = claim({ components: [component({ pages: ['/about'] })] });
    expect(conflictsOf(mine, [{ ...other, components: [component({ pages: ['/about'], exclude_pages: ['/about'] })] }])).toEqual([]);
    expect(conflictsOf(mine, [{ ...other, components: [component({ pages: ['/*'], exclude_pages: ['/about'] })] }])).toHaveLength(1);
  });

  it('an occasion is kept to its pages', () => {
    const occasion = claim({ kind: 'OCCASION', entity_id: 'c', pages: ['/blog/*'], components: [component({ type: 'FESTIVE_BAR' })] });
    expect(conflictsOf(claim({ components: [component({ pages: ['/about'] })] }), [occasion])).toEqual([]);
    expect(conflictsOf(claim(), [occasion])).toHaveLength(1);
  });

  it('two takeovers with one priority cannot run together', () => {
    const takeover = (id: string): WxComponent => component({ id, type: 'TAKEOVER', placement: 'POPUP' });
    const mine = claim({ components: [takeover('t-1')] });
    const [tie] = conflictsOf(mine, [{ ...other, priority: 50, components: [takeover('t-2')] }]);
    expect(tie).toMatchObject({ severity: 'BLOCKING', suggestion: 'Give one of them a higher priority, or other dates.' });
    expect(conflictsOf(mine, [{ ...other, components: [takeover('t-2')] }])[0].severity).toBe('WARNING');
    expect(conflictsOf(mine, [{ ...other, priority: 50, components: [component({ type: 'PROMO_POPUP', placement: 'POPUP' })] }])[0]).toMatchObject({ severity: 'WARNING' });
    expect(conflictsOf(mine, [{ ...other, priority: 50, kind: 'OCCASION', components: [component({ type: 'GREETING_POPUP', placement: 'POPUP' })] }])[0].severity).toBe('WARNING');
  });

  it('names a place without words of its own', () => {
    const floating = (id: string): WxComponent => component({ id, type: 'FLOATING_CTA', placement: 'FLOATING' });
    const [found] = conflictsOf(claim({ components: [floating('f-1')] }), [{ ...other, components: [floating('f-2')] }]);
    expect(found.reason).toContain('floating bottom right');
  });

  it('lists a pair once', () => {
    expect(allConflicts([claim(), other])).toHaveLength(1);
    expect(allConflicts([])).toEqual([]);
  });
});

// ---- What a website is sent

const drawable = (over: Partial<Drawable> = {}): Drawable => ({
  kind: 'CAMPAIGN',
  entity_id: 'a',
  sites: ['MAIN', 'ADS'],
  components: [component({ values: { heading: 'Pods', cta_url: '/about', secondary_cta_url: 'https://www.instagram.com/duncit' } })],
  pages: [],
  exclude_pages: [],
  priority: 50,
  window: OPEN,
  variants: [],
  winner_variant: null,
  utm_campaign: 'pods',
  goal: 'CTA_CLICK',
  ...over,
});

describe('itemOf', () => {
  it('is what the page draws, with the campaign’s tags on its buttons', async () => {
    const item = await itemOf(drawable(), drawable().components[0], 'MAIN');
    expect(item).toMatchObject({ kind: 'CAMPAIGN', entity_id: 'a', layer: 'FLOW', group: 'TOP_BAR', intrusive: false, goal: 'CTA_CLICK', variants: [], starts_at: '2026-11-30T00:00:00.000Z', ends_at: '2026-12-05T00:00:00.000Z' });
    expect(item.values).toMatchObject({ heading: 'Pods', cta_url: '/about?utm_source=duncit_website&utm_medium=website_campaign&utm_campaign=pods&utm_content=announcement_bar', secondary_cta_url: 'https://www.instagram.com/duncit' });
  });

  it('says what one website says', async () => {
    const shown = component({ values: { heading: 'Pods' }, site_overrides: [{ site: 'ADS', values: { heading: 'Ads' } }] });
    expect((await itemOf(drawable(), shown, 'ADS')).values.heading).toBe('Ads');
    expect((await itemOf(drawable(), shown, 'MAIN')).values.heading).toBe('Pods');
  });

  it('sends every variant of a running test, whole', async () => {
    const variants = [
      { key: 'A', name: 'Control', weight: 60, overrides: [] },
      { key: 'B', name: 'Short', weight: 40, overrides: [{ component_id: 'component-1', values: { heading: 'Short' } }] },
    ];
    const item = await itemOf(drawable({ variants }), drawable().components[0], 'MAIN');
    expect(item.variants.map(({ key, weight, values }) => [key, weight, values.heading])).toEqual([['A', 60, 'Pods'], ['B', 40, 'Short']]);
    expect(item.variants[1].values.cta_url).toContain('utm_content=announcement_bar-b');
    const won = await itemOf(drawable({ variants, winner_variant: 'B' }), drawable().components[0], 'MAIN');
    expect([won.variants, won.values.heading]).toEqual([[], 'Short']);
    expect(won.values.cta_url).toContain('utm_content=announcement_bar-b');
  });

  it('an evergreen campaign has no end, and an occasion no tags', async () => {
    const item = await itemOf(drawable({ kind: 'OCCASION', window: FOREVER, utm_campaign: '', goal: null }), drawable().components[0], 'MAIN');
    expect(item).toMatchObject({ ends_at: null, goal: null });
    expect(item.values.cta_url).toBe('/about');
  });
});

describe('itemsOf', () => {
  const shown = async (record: Drawable, path: string, site: 'MAIN' | 'PARTNERS' = 'MAIN') => (await itemsOf(record, site, path)).length;

  it('is what is on, on that website and that page', async () => {
    expect(await shown(drawable(), '/about')).toBe(1);
    expect(await shown(drawable(), '/about', 'PARTNERS')).toBe(0);
    expect(await shown(drawable({ components: [component({ enabled: false })] }), '/about')).toBe(0);
    expect(await shown(drawable({ components: [component({ pages: ['/blog/*'] })] }), '/about')).toBe(0);
    expect(await shown(drawable({ components: [component({ exclude_pages: ['/about'] })] }), '/about')).toBe(0);
    expect(await shown(drawable({ components: [component({ type: 'HERO_BANNER', placement: 'HERO' })] }), '/about')).toBe(0);
    expect(await shown(drawable({ exclude_pages: ['/about'] }), '/about')).toBe(0);
  });

  it('a page of its own is only at its own address', async () => {
    const landing = drawable({ components: [component({ type: 'LANDING_PAGE', placement: 'PAGE', values: { page_slug: 'offer' } })] });
    expect(await shown(landing, '/campaign/offer')).toBe(1);
    expect(await shown(landing, '/campaign/other')).toBe(0);
    expect(await shown(landing, '/occasion/offer')).toBe(0);
    const celebration = drawable({ kind: 'OCCASION', components: [component({ type: 'CELEBRATION_PAGE', placement: 'PAGE', values: { page_slug: 'diwali' } })] });
    expect(await shown(celebration, '/occasion/diwali')).toBe(1);
  });
});

describe('refusals', () => {
  it('name what is wrong, and where', () => {
    expect(badInput('name', 'Too short.')).toMatchObject({ message: 'name: Too short.', extensions: { code: 'BAD_USER_INPUT', issues: [{ path: 'name', message: 'Too short.' }] } });
    expect(invalid([]).message).toBe('');
    expect(notFound('website campaign').extensions.code).toBe('NOT_FOUND');
    expect(refused('No.').extensions.code).toBe('CONFLICT');
    expect(versionConflict('website campaign', 1, 2)).toMatchObject({ extensions: { code: 'VERSION_CONFLICT', current_version: 2 } });
  });

  it('a draft may be unfinished, what visitors see may not', () => {
    const issues = new WxIssues();
    issues.need('heading', 'This is needed.');
    expect(() => issues.refuseWrong()).not.toThrow();
    expect(() => issues.refuseAny()).toThrow('heading: This is needed.');
    issues.add('color', 'Not a colour.');
    expect(() => issues.refuseWrong()).toThrow('color: Not a colour.');
    expect(issues.all.map((one) => one.path)).toEqual(['color', 'heading']);
    expect(() => new WxIssues().refuseAny()).not.toThrow();
  });
});
