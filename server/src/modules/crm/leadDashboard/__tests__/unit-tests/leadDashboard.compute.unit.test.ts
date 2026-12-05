import type { PublicStage } from '@modules/crm/leadStage/leadStage.service';
import {
  NONE_KEY,
  OTHER_KEY,
  addSummaries,
  bandSlices,
  fixedSlices,
  foldTypes,
  prioritySlices,
  stageSlices,
  topOwners,
  topSlices,
  trendPoints,
  type DashboardFacets,
  type FacetSummary,
  type TypeFacets,
} from '../../leadDashboard.compute';

/**
 * The Leads Dashboard's adding up: every type's facets folded into one report
 * — slices in a stable order, the long tail and blanks kept apart, stages in an
 * order every type agrees with, owners summed across types.
 */

const stage = (name: string, outcome = 'OPEN', tone = 'INFO'): PublicStage =>
  ({ id: name, entity_type: 'VENUE_LEAD', name, outcome, tone, phase: 'SALES', probability: 10, sort_order: 0 }) as unknown as PublicStage;

const summary = (over: Partial<FacetSummary> = {}): FacetSummary => ({
  total: 0,
  open: 0,
  won: 0,
  lost: 0,
  unassigned: 0,
  high_priority: 0,
  overdue: 0,
  scored: 0,
  score_sum: 0,
  qualified: 0,
  with_phone: 0,
  with_email: 0,
  with_instagram: 0,
  with_website: 0,
  ...over,
});

const facets = (over: Partial<DashboardFacets> = {}): DashboardFacets => ({
  summary: [],
  trend: [],
  stages: [],
  priorities: [],
  sources: [],
  cities: [],
  bands: [],
  follow_ups: [],
  ages: [],
  owners: [],
  ...over,
});

describe('addSummaries', () => {
  it('adds every figure of every type', () => {
    expect(addSummaries([summary({ total: 2, won: 1, with_email: 2 }), summary({ total: 3, lost: 1, score_sum: 140, scored: 2 })])).toEqual(
      summary({ total: 5, won: 1, lost: 1, with_email: 2, score_sum: 140, scored: 2 })
    );
  });

  it('is all zero with no type', () => {
    expect(addSummaries([])).toEqual(summary());
  });
});

describe('topSlices', () => {
  it('ranks by count, then name, and keeps blanks apart', () => {
    expect(
      topSlices([
        { _id: 'Instagram', count: 3 },
        { _id: '', count: 2 },
        { _id: 'Referral', count: 3 },
        { _id: 'Website', count: 1 },
        { _id: null, count: 1 },
      ])
    ).toEqual([
      { key: 'Instagram', count: 3 },
      { key: 'Referral', count: 3 },
      { key: 'Website', count: 1 },
      { key: NONE_KEY, count: 3 },
    ]);
  });

  it('folds everything past the top ten into one slice', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ _id: `City ${String(i).padStart(2, '0')}`, count: 20 - i }));
    const slices = topSlices(rows);
    expect(slices).toHaveLength(11);
    expect(slices[9]).toEqual({ key: 'City 09', count: 11 });
    expect(slices[10]).toEqual({ key: OTHER_KEY, count: 10 + 9 });
  });

  it('names a tie between spellings the same way every time', () => {
    const [first] = ['delhi', 'Delhi'].sort((a, b) => a.localeCompare(b));
    expect(topSlices([{ _id: 'Delhi', count: 1 }, { _id: 'delhi', count: 1 }], true)).toEqual([{ key: first, count: 2 }]);
    expect(topSlices([{ _id: 'delhi', count: 1 }, { _id: 'Delhi', count: 1 }], true)).toEqual([{ key: first, count: 2 }]);
  });

  it('reads one city in any letter case as one, named by the spelling most leads use', () => {
    expect(
      topSlices(
        [
          { _id: 'Lucknow', count: 2 },
          { _id: 'lucknow', count: 1 },
          { _id: 'Delhi', count: 1 },
        ],
        true
      )
    ).toEqual([
      { key: 'Lucknow', count: 3 },
      { key: 'Delhi', count: 1 },
    ]);
  });

  it('is empty with no leads', () => {
    expect(topSlices([])).toEqual([]);
  });
});

describe('fixedSlices', () => {
  it('lists every key in order, zero when no lead has it, and drops keys outside the list', () => {
    expect(fixedSlices(['OVERDUE', 'TODAY', 'NONE'], [{ _id: 'NONE', count: 4 }, { _id: 'ELSE', count: 9 }, { _id: 'NONE', count: 1 }])).toEqual([
      { key: 'OVERDUE', count: 0 },
      { key: 'TODAY', count: 0 },
      { key: 'NONE', count: 5 },
    ]);
  });
});

describe('prioritySlices', () => {
  it('puts High first, then Medium and Low, any other value, then leads with none', () => {
    expect(
      prioritySlices([
        { _id: 'Low', count: 1 },
        { _id: 'Urgent', count: 2 },
        { _id: 'High', count: 3 },
        { _id: 'Critical', count: 1 },
        { _id: '', count: 4 },
      ])
    ).toEqual([
      { key: 'High', count: 3 },
      { key: 'Medium', count: 0 },
      { key: 'Low', count: 1 },
      { key: 'Critical', count: 1 },
      { key: 'Urgent', count: 2 },
      { key: NONE_KEY, count: 4 },
    ]);
  });

  it('leaves the none slice out when every lead has a priority', () => {
    expect(prioritySlices([{ _id: 'Medium', count: 2 }]).map((slice) => slice.key)).toEqual(['High', 'Medium', 'Low']);
  });
});

describe('bandSlices', () => {
  it('names the five bands and counts the leads not scored yet', () => {
    expect(bandSlices([{ _id: 0, count: 1 }, { _id: 4, count: 2 }], 10, 3)).toEqual([
      { key: 'B0', count: 1 },
      { key: 'B1', count: 0 },
      { key: 'B2', count: 0 },
      { key: 'B3', count: 0 },
      { key: 'B4', count: 2 },
      { key: 'UNSCORED', count: 7 },
    ]);
  });

  it('never counts fewer than no unscored leads', () => {
    expect(bandSlices([], 1, 2).at(-1)).toEqual({ key: 'UNSCORED', count: 0 });
  });
});

describe('stageSlices', () => {
  const venue: TypeFacets = {
    type: 'VENUE_LEAD',
    stages: [stage('New', 'OPEN', 'PRIMARY'), stage('Visited'), stage('Won', 'WON', 'SUCCESS')],
    facets: facets({ stages: [{ _id: 'New', count: 2 }, { _id: 'Won', count: 1 }, { _id: 'Old status', count: 3 }, { _id: 'Gone', count: 0 }] }),
  };
  const host: TypeFacets = {
    type: 'HOST_LEAD',
    stages: [stage('New', 'OPEN', 'WARNING'), stage('Pitched'), stage('Won', 'WON', 'SUCCESS'), stage('Lost', 'LOST', 'ERROR')],
    facets: facets({ stages: [{ _id: 'Pitched', count: 4 }, { _id: 'New', count: 1 }, { _id: null, count: 1 }, { _id: 'Zeta old', count: 3 }] }),
  };

  it('lists each stage once in an order both types agree with, in the first type’s colour', () => {
    expect(stageSlices([venue, host])).toEqual([
      { name: 'New', tone: 'PRIMARY', outcome: 'OPEN', count: 3 },
      { name: 'Pitched', tone: 'INFO', outcome: 'OPEN', count: 4 },
      { name: 'Visited', tone: 'INFO', outcome: 'OPEN', count: 0 },
      { name: 'Won', tone: 'SUCCESS', outcome: 'WON', count: 1 },
      { name: 'Lost', tone: 'ERROR', outcome: 'LOST', count: 0 },
      { name: 'Old status', tone: 'NEUTRAL', outcome: 'OPEN', count: 3 },
      { name: 'Zeta old', tone: 'NEUTRAL', outcome: 'OPEN', count: 3 },
      { name: NONE_KEY, tone: 'NEUTRAL', outcome: 'OPEN', count: 1 },
    ]);
  });
});

describe('trendPoints', () => {
  it('draws every period, adding each type’s leads and wins', () => {
    const venue: TypeFacets = { type: 'VENUE_LEAD', stages: [], facets: facets({ trend: [{ _id: '2026-12-01', count: 2, won: 1 }] }) };
    const host: TypeFacets = {
      type: 'HOST_LEAD',
      stages: [],
      facets: facets({ trend: [{ _id: '2026-12-01', count: 1, won: 0 }, { _id: '2026-12-03', count: 4, won: 2 }] }),
    };
    expect(trendPoints([venue, host], ['2026-12-01', '2026-12-02', '2026-12-03'])).toEqual([
      { period: '2026-12-01', total: 3, won: 1, by_type: [{ entity_type: 'VENUE_LEAD', count: 2 }, { entity_type: 'HOST_LEAD', count: 1 }] },
      { period: '2026-12-02', total: 0, won: 0, by_type: [{ entity_type: 'VENUE_LEAD', count: 0 }, { entity_type: 'HOST_LEAD', count: 0 }] },
      { period: '2026-12-03', total: 4, won: 2, by_type: [{ entity_type: 'VENUE_LEAD', count: 0 }, { entity_type: 'HOST_LEAD', count: 4 }] },
    ]);
  });
});

describe('topOwners', () => {
  const row = (id: string, total: number, name: string | null = null, open = 0) => ({ _id: id, name, total, open, won: 1, overdue: 1 });

  it('sums a member over every type and names them from their account', () => {
    const owners = topOwners([row('u1', 2, 'Old text'), row('u1', 3), row('Free Text', 1, '  ')], new Map([['u1', 'Asha Rao']]));
    expect(owners).toEqual([
      { id: 'u1', name: 'Asha Rao', total: 5, open: 0, won: 2, overdue: 2 },
      { id: 'Free Text', name: 'Free Text', total: 1, open: 0, won: 1, overdue: 1 },
    ]);
  });

  it('keeps the stored name when no account matches, breaks ties by open leads then id, and shows ten', () => {
    const rows = [row('b', 5, 'Bee', 1), row('a', 5, 'Ay', 1), row('c', 5, 'Cee', 3), ...Array.from({ length: 9 }, (_, i) => row(`z${i}`, 1))];
    const owners = topOwners(rows, new Map());
    expect(owners).toHaveLength(10);
    expect(owners.slice(0, 3).map((owner) => owner.name)).toEqual(['Cee', 'Ay', 'Bee']);
  });
});

describe('foldTypes', () => {
  it('adds every type into totals, rates and breakdowns', () => {
    const venue: TypeFacets = {
      type: 'VENUE_LEAD',
      stages: [stage('New'), stage('Won', 'WON')],
      facets: facets({
        summary: [summary({ total: 4, open: 2, won: 1, lost: 1, unassigned: 1, high_priority: 1, overdue: 1, scored: 2, score_sum: 150, qualified: 1, with_phone: 3, with_email: 2, with_instagram: 1, with_website: 1 })],
        priorities: [{ _id: 'High', count: 4 }],
        sources: [{ _id: 'Instagram', count: 4 }],
        cities: [{ _id: 'Lucknow', count: 4 }],
        bands: [{ _id: 3, count: 1 }, { _id: 4, count: 1 }],
        follow_ups: [{ _id: 'OVERDUE', count: 1 }, { _id: 'NONE', count: 1 }],
        ages: [{ _id: 'D0_7', count: 2 }],
        owners: [{ _id: 'u1', name: 'Asha', total: 3, open: 2, won: 1, overdue: 1 }],
      }),
    };
    const host: TypeFacets = { type: 'HOST_LEAD', stages: [stage('New')], facets: facets() };
    const report = foldTypes([venue, host], [], new Map());
    expect(report.totals).toEqual({
      total: 4,
      open: 2,
      won: 1,
      lost: 1,
      conversion_rate: 0.25,
      win_rate: 0.5,
      unassigned: 1,
      high_priority: 1,
      overdue_follow_ups: 1,
      scored: 2,
      qualified: 1,
      avg_quality_score: 75,
    });
    expect(report.by_type).toEqual([
      { entity_type: 'VENUE_LEAD', total: 4, open: 2, won: 1, lost: 1, conversion_rate: 0.25, avg_quality_score: 75 },
      { entity_type: 'HOST_LEAD', total: 0, open: 0, won: 0, lost: 0, conversion_rate: null, avg_quality_score: null },
    ]);
    expect(report.contact).toEqual({ with_phone: 3, with_email: 2, with_instagram: 1, with_website: 1 });
    expect(report.quality_bands.map((slice) => slice.count)).toEqual([0, 0, 0, 1, 1, 2]);
    expect(report.follow_ups).toEqual([
      { key: 'OVERDUE', count: 1 },
      { key: 'TODAY', count: 0 },
      { key: 'UPCOMING', count: 0 },
      { key: 'NONE', count: 1 },
    ]);
    expect(report.ages[0]).toEqual({ key: 'D0_7', count: 2 });
    expect(report.sources).toEqual([{ key: 'Instagram', count: 4 }]);
    expect(report.cities).toEqual([{ key: 'Lucknow', count: 4 }]);
    expect(report.priorities[0]).toEqual({ key: 'High', count: 4 });
    expect(report.owners).toEqual([{ id: 'u1', name: 'Asha', total: 3, open: 2, won: 1, overdue: 1 }]);
    expect(report.trend).toEqual([]);
  });

  it('answers no rate rather than 0 with no leads at all', () => {
    const report = foldTypes([], [], new Map());
    expect(report.totals).toMatchObject({ total: 0, conversion_rate: null, win_rate: null, avg_quality_score: null });
    expect(report.stages).toEqual([]);
  });
});
