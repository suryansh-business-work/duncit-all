import { fallbackT } from '@/i18n/fallback';
import {
  fromFilterValues,
  makeLeadListFiltersSchema,
  toFilterValues,
} from '@/forms/lead-list-filters';
import {
  EMPTY_LEAD_FILTERS,
  leadFilterChips,
  leadFilterFields,
  toTableFilters,
  withoutFilter,
  type LeadListFilters,
} from '../filterFields';
import { LEAD_LIST_KINDS, type LeadListRow } from '../listKinds';
import {
  FOLLOW_UP_FIRST,
  NEAREST_FIRST,
  defaultSort,
  effectiveSort,
  sortFieldsFor,
  toTableQuery,
} from '../listQuery';
import { EMAIL_LOOKUP_LIMIT, recentEmails } from '../useListEmailStatuses';
import { areaChoices, cityChoices } from '../useNearbyPlaces';
import { nearbyLabel } from '../useLeadListState';

/** The listing's filters, order and nearby wording — what the phone sends the `*LeadsTable` reads. */

const venue = LEAD_LIST_KINDS.VENUE_LEAD;
const creator = LEAD_LIST_KINDS.CREATOR_LEAD;
const none = EMPTY_LEAD_FILTERS;
const picked = (...selected: string[]) => ({ ...none.status, selected });
const ALL_SET: LeadListFilters = {
  ...none,
  name: { ...none.name, op: 'ne', value: ' Arena ' },
  email: { ...none.email, op: 'eq', value: 'a@b.co' },
  status: picked('Won'),
  priority: picked('High'),
  assignee: picked('u1'),
  superCategory: picked('sc1'),
  platforms: picked('IOS'),
  qualification: picked('QUALIFIED'),
  verification: picked('COMPLETE'),
  city: { ...none.city, value: ' Pune ' },
  extra: { ...none.extra, value: 'Instagram' },
  score: { ...none.score, op: 'between', value: '40', valueTo: '90.5' },
  followUp: {
    ...none.followUp,
    from: new Date(2026, 10, 1, 12),
    to: new Date(2026, 10, 3, 12),
  },
  distance: { ...none.distance, op: 'lte', value: '3' },
};

describe('toTableFilters', () => {
  it('sends every set filter in the table contract’s terms, in the portal’s column order', () => {
    expect(toTableFilters(ALL_SET, venue, true)).toEqual([
      { field: 'venue_name', op: 'ne', value: 'Arena' },
      { field: 'distance_km', op: 'lte', value: '3' },
      { field: 'quality_score', op: 'between', values: ['40', '90.5'] },
      { field: 'quality_qualification', op: 'in', values: ['QUALIFIED'] },
      { field: 'quality_verification', op: 'in', values: ['COMPLETE'] },
      { field: 'duncit_platforms', op: 'in', values: ['IOS'] },
      { field: 'email', op: 'eq', value: 'a@b.co' },
      { field: 'city', op: 'contains', value: 'Pune' },
      { field: 'lead_status', op: 'in', values: ['Won'] },
      { field: 'priority', op: 'in', values: ['High'] },
      { field: 'super_category_id', op: 'in', values: ['sc1'] },
      { field: 'assigned_to', op: 'in', values: ['u1'] },
      {
        field: 'next_follow_up_date',
        op: 'between',
        values: [
          new Date(2026, 10, 1).toISOString(),
          new Date(2026, 10, 3, 23, 59, 59, 999).toISOString(),
        ],
      },
    ]);
  });

  it('drops what a kind or a listing without a nearby search cannot filter by', () => {
    const filters = toTableFilters(ALL_SET, creator, false);
    expect(filters.some((f) => f.field === 'duncit_platforms')).toBe(false);
    expect(filters.find((f) => f.field === 'distance_km')).toBeUndefined();
    expect(filters.find((f) => f.field === 'primary_platform')).toEqual({
      field: 'primary_platform',
      op: 'contains',
      value: 'Instagram',
    });
    expect(toTableFilters(none, venue, true)).toEqual([]);
    expect(toTableFilters({ ...none, city: { ...none.city, value: '  ' } }, venue, false)).toEqual(
      [],
    );
  });

  it('builds one page’s query, a blank search sent as none', () => {
    expect(
      toTableQuery(
        { search: '  ', filters: none, sort: FOLLOW_UP_FIRST, kind: venue, nearby: false },
        2,
        25,
      ),
    ).toEqual({
      search: null,
      page: 2,
      page_size: 25,
      sort_by: 'next_follow_up_date',
      sort_dir: 'asc',
      filters: [],
    });
  });
});

describe('leadFilterChips', () => {
  const labels = { u1: 'Asha', sc1: 'Sports' };
  const chipsOf = (filters: LeadListFilters, nearby = true) =>
    Object.fromEntries(
      leadFilterChips(filters, { kind: venue, nearby, labels }, fallbackT).map((chip) => [
        chip.key,
        chip.label,
      ]),
    );

  it('words each applied filter as the portal’s chip, ids by name and dates as the app shows them', () => {
    expect(chipsOf(ALL_SET)).toEqual({
      name: 'Venue ≠ Arena',
      distance: 'Distance ≤ 3',
      score: 'Quality Score: 40 – 90.5',
      qualification: 'Qualification: Qualified',
      verification: 'Verification: Verification complete',
      platforms: 'Devices: iOS',
      email: 'Email = a@b.co',
      city: 'City contains Pune',
      status: 'Status: Won',
      priority: 'Priority: High',
      superCategory: 'Super Category: Sports',
      assignee: 'Assigned To: Asha',
      followUp: 'Follow-up: 01 Nov 2026 – 03 Nov 2026',
    });
  });

  it('shows the raw value of a person it has no name for, and no chip for what is not applied', () => {
    expect(chipsOf({ ...none, assignee: picked('u9') })).toEqual({ assignee: 'Assigned To: u9' });
    expect(chipsOf(none)).toEqual({});
    expect(chipsOf(ALL_SET, false)).not.toHaveProperty('distance');
  });

  it('takes one filter off and leaves the others', () => {
    const left = withoutFilter(ALL_SET, 'city');
    expect(left.city).toEqual(none.city);
    expect(left.status).toBe(ALL_SET.status);
  });
});

describe('order', () => {
  it('only sorts nearest first while a nearby search is on', () => {
    expect(defaultSort(true)).toBe(NEAREST_FIRST);
    expect(defaultSort(false)).toBe(FOLLOW_UP_FIRST);
    expect(effectiveSort(NEAREST_FIRST, true)).toBe(NEAREST_FIRST);
    expect(effectiveSort(NEAREST_FIRST, false)).toBe(FOLLOW_UP_FIRST);
    const byName = { field: 'venue_name', dir: 'desc' as const };
    expect(effectiveSort(byName, false)).toBe(byName);
  });

  it('offers the server’s sortable fields, the kind’s extra column and, nearby, Distance first', () => {
    expect(sortFieldsFor(venue, false).map((f) => f.field)).toEqual([
      'next_follow_up_date',
      'venue_name',
      'created_at',
      'quality_score',
      'lead_status',
      'priority',
      'super_category_id',
      'city',
      'email',
      'assigned_to',
    ]);
    const host = sortFieldsFor(LEAD_LIST_KINDS.HOST_LEAD, true);
    expect(host[0]).toEqual({ field: 'distance_km', labelKey: 'crm.nearby.distance' });
    expect(host.at(-1)).toEqual({ field: 'host_type', labelKey: 'shell.common.type' });
  });
});

describe('Filters sheet rules', () => {
  const schema = makeLeadListFiltersSchema(fallbackT);
  const values = toFilterValues(none, FOLLOW_UP_FIRST);
  const issues = (over: Partial<LeadListFilters>) => {
    const result = schema.safeParse({ ...values, ...over });
    return result.success
      ? []
      : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  };
  const score = (over: Partial<LeadListFilters['score']>) => ({
    score: { ...none.score, ...over },
  });

  it('takes empty filters and round-trips them with the order', () => {
    expect(issues({})).toEqual([]);
    expect(fromFilterValues({ ...values, sortField: 'city', sortDir: 'desc' })).toEqual({
      filters: none,
      sort: { field: 'city', dir: 'desc' },
    });
  });

  it('takes a decimal score at either end of the scale, and refuses one off it or not a number', () => {
    expect(issues(score({ value: '0' }))).toEqual([]);
    expect(issues(score({ value: ' 99.5 ' }))).toEqual([]);
    expect(issues(score({ value: '100' }))).toEqual([]);
    for (const value of ['-1', '100.1', 'abc', '1.2.3'])
      expect(issues(score({ value }))).toEqual(['score.value: Enter a score from 0 to 100']);
    expect(issues(score({ op: 'between', value: '10', valueTo: '101' }))).toEqual([
      'score.valueTo: Enter a score from 0 to 100',
    ]);
  });

  it('refuses a range the wrong way round, and ignores the second value outside a range', () => {
    expect(issues(score({ op: 'between', value: '80', valueTo: '40' }))).toEqual([
      'score.valueTo: The first value cannot be after the second',
    ]);
    expect(issues(score({ op: 'between', value: '40', valueTo: '40' }))).toEqual([]);
    expect(issues(score({ op: 'gte', value: '80', valueTo: '400' }))).toEqual([]);
    expect(
      issues({
        followUp: { ...none.followUp, from: new Date(2026, 1, 2), to: new Date(2026, 1, 1) },
      }),
    ).toEqual(['followUp.to: The first value cannot be after the second']);
    expect(
      issues({
        created: { ...none.created, from: new Date(2026, 1, 2), to: new Date(2026, 1, 1) },
      }),
    ).toEqual(['created.to: The first value cannot be after the second']);
  });

  it('refuses a distance of 0 or less, and takes a decimal one', () => {
    const distance = (value: string) => ({ distance: { ...none.distance, value } });
    expect(issues(distance('0.5'))).toEqual([]);
    for (const value of ['0', '-2', 'Infinity'])
      expect(issues(distance(value))).toEqual(['distance.value: Enter a distance above 0 km']);
  });
});

describe('what a kind filters by', () => {
  it('has Devices only where the server matches accounts, and Distance only nearby', () => {
    const keys = (kind: typeof venue, nearby: boolean) =>
      leadFilterFields(kind, nearby).map((column) => column.key);
    expect(keys(venue, false)).not.toContain('extra');
    expect(keys(venue, false)).toContain('platforms');
    expect(keys(creator, true)).toEqual(expect.arrayContaining(['extra', 'distance']));
    expect(keys(creator, true)).not.toContain('platforms');
  });
});

describe('recentEmails', () => {
  it('asks for the primary email of the newest rows, never more than one lookup takes', () => {
    const rows = Array.from(
      { length: EMAIL_LOOKUP_LIMIT + 5 },
      (_, index) => ({ contacts: [{ email: `l${index}@x.co` }] }) as LeadListRow,
    );
    const emails = recentEmails(rows);
    expect(emails).toHaveLength(EMAIL_LOOKUP_LIMIT);
    expect(emails[0]).toBe('l5@x.co');
    expect(recentEmails([{ contacts: [] } as unknown as LeadListRow])).toEqual(['']);
  });
});

describe('Nearby leads places and wording', () => {
  const locations = [
    {
      city: 'Pune',
      location_zones: [{ zone_name: 'Kothrud' }, { zone_name: 'Baner' }, { zone_name: null }],
    },
    { city: 'Mumbai', location_zones: null },
    { city: 'Pune', location_zones: [{ zone_name: 'Baner' }] },
    { city: null },
  ];

  it('lists each admin city once, A–Z, and the picked city’s areas', () => {
    expect(cityChoices(locations).map((c) => c.value)).toEqual(['Mumbai', 'Pune']);
    expect(areaChoices(locations, 'Pune').map((a) => a.label)).toEqual(['Baner', 'Kothrud']);
    expect(areaChoices(locations, '')).toEqual([]);
    expect(areaChoices(locations, 'Mumbai')).toEqual([]);
  });

  it('names the search as the portal’s chip does', () => {
    expect(nearbyLabel({ source: 'me', city: '', area: '', radius_km: 5 }, fallbackT)).toBe(
      'Within 5 km of you',
    );
    expect(nearbyLabel({ source: 'place', city: 'Pune', area: '', radius_km: 2 }, fallbackT)).toBe(
      'Within 2 km of Pune',
    );
    expect(
      nearbyLabel({ source: 'place', city: 'Pune', area: 'Baner', radius_km: 2 }, fallbackT),
    ).toBe('Within 2 km of Baner, Pune');
  });
});
