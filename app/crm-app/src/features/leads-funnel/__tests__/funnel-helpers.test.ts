import { fallbackT } from '@/i18n/fallback';
import {
  ALL_TYPES,
  NO_FILTERS,
  activeFilterCount,
  makeFunnelFiltersSchema,
  toDashboardInput,
  toFunnelInput,
} from '../funnelFilters';
import { daysText, funnelTiles, percentText, truncatedAt } from '../funnelTiles';
import { PHASE_KEY, phaseKey } from '../stageCopy';

/** The funnel's pure pieces: the request it sends, the filter rules, the tile values and the words. */

const totals = {
  leads: 10,
  open: 5,
  won: 2,
  lost: 1,
  unstaged: 0,
  stale: 2,
  win_rate: 0.6667,
  conversion_rate: 0.2,
  expected_wins: 1.25,
  avg_days_to_win: 12.6,
};

describe('toFunnelInput', () => {
  it('sends every type folded together with no filters as nulls', () => {
    expect(toFunnelInput(ALL_TYPES, NO_FILTERS)).toEqual({
      entity_type: null,
      from: null,
      to: null,
      lead_source: null,
      city: null,
      assigned_user_id: null,
    });
  });

  it('sends one type, whole days as yyyy-MM-dd, the source, the trimmed city and the assignee, never the priority', () => {
    const input = toFunnelInput('HOST_LEAD', {
      from: new Date(2026, 10, 3, 18, 45),
      to: new Date(2026, 11, 1, 9, 0),
      source: 'Instagram',
      city: '  Pune ',
      assigneeId: 'u1',
      assigneeName: 'Asha',
      priority: 'High',
    });
    expect(input).toEqual({
      entity_type: 'HOST_LEAD',
      from: '2026-11-03',
      to: '2026-12-01',
      lead_source: 'Instagram',
      city: 'Pune',
      assigned_user_id: 'u1',
    });
  });

  it('leaves out a city of only spaces', () => {
    expect(toFunnelInput(ALL_TYPES, { ...NO_FILTERS, city: '   ' }).city).toBeNull();
  });
});

describe('toDashboardInput', () => {
  it('sends the funnel input plus the priority, and null when none is picked', () => {
    expect(
      toDashboardInput('VENUE_LEAD', { ...NO_FILTERS, priority: 'High', city: ' Pune' }),
    ).toEqual({
      entity_type: 'VENUE_LEAD',
      from: null,
      to: null,
      lead_source: null,
      city: 'Pune',
      assigned_user_id: null,
      priority: 'High',
    });
    expect(toDashboardInput(ALL_TYPES, NO_FILTERS).priority).toBeNull();
  });
});

describe('activeFilterCount', () => {
  it('counts each filter that is on, a blank city not among them', () => {
    expect(activeFilterCount(NO_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...NO_FILTERS, city: '  ' })).toBe(0);
    expect(
      activeFilterCount({
        from: new Date(),
        to: new Date(),
        source: 'Referral',
        city: 'Pune',
        assigneeId: 'u1',
        assigneeName: 'Asha',
        priority: 'High',
      }),
    ).toBe(6);
  });
});

describe('makeFunnelFiltersSchema', () => {
  const schema = makeFunnelFiltersSchema(fallbackT);

  it('takes a start day on or before the end day, the same day included', () => {
    const day = new Date(2026, 10, 3, 9);
    expect(
      schema.safeParse({ ...NO_FILTERS, from: day, to: new Date(2026, 10, 3, 8) }).success,
    ).toBe(true);
    expect(schema.safeParse({ ...NO_FILTERS, from: day }).success).toBe(true);
  });

  it('refuses a start day after the end day, on the end day field', () => {
    const result = schema.safeParse({
      ...NO_FILTERS,
      from: new Date(2026, 10, 4),
      to: new Date(2026, 10, 3),
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ['to'],
      message: 'The start date must be on or before the end date.',
    });
  });
});

describe('funnel tiles', () => {
  it('words rates as whole percentages and an undividable one as not enough data', () => {
    expect(percentText(fallbackT, 0.416)).toBe('42%');
    expect(percentText(fallbackT, null)).toBe('Not enough data');
  });

  it('words days rounded to whole days, one day singular, none as not enough data', () => {
    expect(daysText(fallbackT, 12.6)).toBe('13 days');
    expect(daysText(fallbackT, 1.2)).toBe('1 day');
    expect(daysText(fallbackT, null)).toBe('Not enough data');
    expect(daysText(fallbackT, undefined)).toBe('Not enough data');
  });

  it('lists the nine tiles in the portal’s order, the rates and estimates with their hints', () => {
    const tiles = funnelTiles(fallbackT, totals);
    expect(tiles.map((tile) => [tile.key, tile.value])).toEqual([
      ['leads', '10'],
      ['open', '5'],
      ['won', '2'],
      ['lost', '1'],
      ['winRate', '67%'],
      ['conversion', '20%'],
      ['expectedWins', '1.3'],
      ['avgDaysToWin', '13 days'],
      ['stale', '2'],
    ]);
    expect(tiles.filter((tile) => tile.hint).map((tile) => tile.key)).toEqual([
      'winRate',
      'conversion',
      'expectedWins',
      'avgDaysToWin',
      'stale',
    ]);
    expect(tiles[4]?.hint).toBe('Won out of every lead that closed, won or lost.');
  });

  it('names how many newest leads a truncated funnel read, from the types it cut', () => {
    const type = (leads: number, truncated: boolean) => ({
      entity_type: 'VENUE_LEAD' as const,
      leads,
      open: 0,
      won: 0,
      lost: 0,
      conversion_rate: null,
      truncated,
    });
    expect(truncatedAt({ by_type: [type(120, false), type(50000, true)] })).toBe(50000);
    expect(truncatedAt({ by_type: [type(3, false)] })).toBe(0);
  });
});

describe('phaseKey', () => {
  it('gives each funnel half its words, and draws an unknown half as Sales', () => {
    expect(phaseKey('MARKETING')).toBe(PHASE_KEY.MARKETING);
    expect(phaseKey('SALES')).toBe(PHASE_KEY.SALES);
    expect(phaseKey('SUPPORT')).toBe(PHASE_KEY.SALES);
  });
});
