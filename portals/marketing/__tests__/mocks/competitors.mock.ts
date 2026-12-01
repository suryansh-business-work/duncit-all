import { createElement, useState, type ComponentType, type ReactNode } from 'react';
import { GraphQLError, type DocumentNode } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import * as Q from '../../src/pages/competitors/queries';
import { AUDIENCE_LIST_OWNERS } from '../../src/pages/target-audience-page/queries';
import {
  DIMENSIONS,
  METRIC_KEYS,
  type Analysis,
  type Business,
  type BusinessRow,
  type BusinessScore,
  type Candidate,
  type Comparison,
  type Competitor,
  type CompetitorContext,
  type CompetitorRow,
  type Dashboard,
  type Detail,
  type DimensionScore,
  type Item,
  type OwnAccount,
  type Point,
  type Ranked,
  type Search,
  type Settings,
  type Source,
  type SourceMetrics,
  type Suggestion,
  type WeightRow,
  type WhatsappGroup,
} from '../../src/pages/competitors/types';

/* -------------------------------------------------------------- factories */

export const makeBusiness = (over: Partial<Business> = {}): Business => ({
  id: 'b1',
  name: 'Pods',
  description: 'Small meetups',
  keywords: ['meetup'],
  cities: ['Lucknow'],
  weights: null,
  is_active: true,
  syncing: false,
  comparing: false,
  analysis_error: '',
  last_synced_at: '2026-11-30T06:00:00.000Z',
  last_analysis_at: null,
  next_analysis_at: null,
  ...over,
});

export const STORE = makeBusiness({ id: 'b2', name: 'Store', description: '', last_synced_at: null });

export const makeCompetitorRow = (over: Partial<CompetitorRow> = {}): CompetitorRow => ({
  id: 'c1',
  name: 'Misfits',
  city: 'Gurugram',
  logo_url: '',
  business_ids: ['b1'],
  status: 'ACTIVE',
  origin: 'MANUAL',
  source_count: 3,
  failing_sources: 0,
  last_score: 61.5,
  syncing: false,
  last_synced_at: '2026-11-30T06:00:00.000Z',
  created_at: '2026-11-01T06:00:00.000Z',
  ...over,
});

export const makeContext = (over: Partial<CompetitorContext> = {}): CompetitorContext => ({
  summary: 'Runs weekly sports meetups.',
  positioning: 'Play with strangers',
  audience: 'People new to a city',
  offers: ['First game free'],
  pricing: '₹250 a game',
  content_themes: ['Recap reels'],
  tone: 'Cheerful',
  strengths: ['Regular venues'],
  weaknesses: ['No pets'],
  recent_moves: ['Opened in Noida'],
  updated_at: '2026-11-29T06:00:00.000Z',
  ...over,
});

export const makeCompetitor = (over: Partial<Competitor> = {}): Competitor => ({
  ...makeCompetitorRow(),
  description: 'Sports meetups',
  notes: 'Strong in Gurugram',
  context: makeContext(),
  context_error: '',
  ...over,
});

export const NO_METRICS = Object.fromEntries(METRIC_KEYS.map((key) => [key, null])) as SourceMetrics;

export const makeSource = (over: Partial<Source> = {}): Source => ({
  id: 'src1',
  owner: 'COMPETITOR',
  owner_id: 'c1',
  kind: 'INSTAGRAM',
  url: 'https://www.instagram.com/misfits/',
  handle: 'misfits',
  label: '',
  origin: 'MANUAL',
  is_active: true,
  status: 'OK',
  read_by: 'OFFICIAL_API',
  message: '',
  profile: { name: 'Misfits India', bio: '' },
  metrics: { ...NO_METRICS, followers: 12400, engagement_rate_pct: 3.25 },
  checks: [],
  last_synced_at: '2026-11-30T06:00:00.000Z',
  next_sync_at: null,
  ...over,
});

export const makeItem = (over: Partial<Item> = {}): Item => ({
  id: 'i1',
  owner: 'COMPETITOR',
  owner_name: 'Misfits',
  source_kind: 'INSTAGRAM',
  kind: 'POST',
  title: '',
  text: 'Sunday football recap',
  url: 'https://www.instagram.com/p/abc/',
  published_at: '2026-11-28T06:00:00.000Z',
  likes: 1200,
  comments: 40,
  views: null,
  ...over,
});

export const scoresOf = (scores: Partial<Record<(typeof DIMENSIONS)[number], number>>, weight = 10): DimensionScore[] =>
  DIMENSIONS.map((key) => ({ key, score: scores[key] ?? null, weight }));

export const makeRanked = (over: Partial<Ranked> = {}): Ranked => ({
  owner: 'COMPETITOR',
  owner_id: 'c1',
  name: 'Misfits',
  overall: 72,
  rank: 1,
  coverage_pct: 85.5,
  dimensions: scoresOf({ REACH: 90, WEB: 35 }),
  metrics: { followers: 12400, followers_change_pct: 2.4, engagement_rate_pct: 3.25, posts_per_week: 5 },
  ...over,
});

export const OWN_RANKED = makeRanked({
  owner: 'OWN',
  owner_id: 'b1',
  name: 'Pods',
  overall: 55.4,
  rank: 2,
  coverage_pct: 60,
  dimensions: scoresOf({ REACH: 20 }),
  metrics: { followers: 900, followers_change_pct: -1, engagement_rate_pct: 6, posts_per_week: 2 },
});

export const UNRANKED = makeRanked({
  owner_id: 'c9',
  name: 'Newcomer',
  overall: null,
  rank: null,
  coverage_pct: 0,
  dimensions: [],
  metrics: { followers: null, followers_change_pct: null, engagement_rate_pct: null, posts_per_week: null },
});

export const makeBusinessRow = (over: Partial<BusinessRow> = {}): BusinessRow => ({
  id: 'b1',
  name: 'Pods',
  competitors: 4,
  own_score: 55.4,
  own_rank: 2,
  ranked: 5,
  average_score: 48,
  best_score: 72,
  best_name: 'Misfits',
  open_suggestions: 6,
  ...over,
});

export const makeDashboard = (over: Partial<Dashboard> = {}): Dashboard => ({
  business: { id: 'b1', name: 'Pods', syncing: false, last_synced_at: '2026-11-30T06:00:00.000Z' },
  businesses: [makeBusinessRow()],
  totals: { competitors: 4, sources: 12, failing_sources: 2, new_items: 34, candidates: 5, open_suggestions: 6 },
  ranking: [makeRanked(), OWN_RANKED, UNRANKED],
  dimensions: [
    { key: 'REACH', own: 20, average: 50, best: 90, best_name: 'Misfits' },
    { key: 'WEB', own: null, average: 35, best: 35, best_name: 'Misfits' },
    { key: 'GROWTH', own: null, average: null, best: null, best_name: '' },
  ],
  score_trend: { days: ['2026-11-29', '2026-11-30'], own: [null, 55.4], best: [70, 72], average: [47, 48] },
  audience_trend: { days: ['2026-11-29', '2026-11-30'], own: [880, 900], competitors: [40000, null] },
  audience: [
    { owner: 'COMPETITOR', owner_id: 'c1', name: 'Misfits', followers: 12400, share_pct: 93 },
    { owner: 'OWN', owner_id: 'b1', name: 'Pods', followers: 900, share_pct: 7 },
  ],
  source_kinds: [
    { kind: 'INSTAGRAM', count: 4 },
    { kind: 'GOOGLE_PLACE', count: 2 },
  ],
  top_items: [makeItem()],
  latest_analysis: { id: 'a1', headline: 'Misfits leads on reach', summary: 'They post twice as often.', created_at: '2026-11-29T06:00:00.000Z' },
  ...over,
});

export const makePoint = (over: Partial<Point> = {}): Point => ({
  area: 'CONTENT',
  title: 'Recap reels',
  competitors_do: 'Post a reel after every game',
  we_do: 'Post a photo a week',
  gap: 'Four reels a week',
  recommendation: 'Post a recap reel after every pod',
  impact: 'HIGH',
  competitor_ids: ['c1'],
  evidence: [{ label: 'Sunday recap', url: 'https://www.instagram.com/p/abc/' }],
  ...over,
});

export const makeAnalysis = (over: Partial<Analysis> = {}): Analysis => ({
  id: 'a1',
  headline: 'Misfits leads on reach',
  summary: 'They post twice as often.',
  points: [makePoint()],
  strengths: ['Pet-friendly pods'],
  weaknesses: ['Few reels'],
  opportunities: ['Noida'],
  threats: ['Cheaper games'],
  own_score: 55.4,
  suggestion_count: 3,
  created_at: '2026-11-29T06:00:00.000Z',
  ...over,
});

export const WEIGHTS: WeightRow[] = DIMENSIONS.map((key) => ({ key, weight: key === 'COMMUNITY' ? 0 : 10 }));

export const makeComparison = (over: Partial<Comparison> = {}): Comparison => ({
  business: makeBusiness(),
  weights: [
    { key: 'REACH', weight: 20 },
    { key: 'WEB', weight: 15 },
    { key: 'COMMUNITY', weight: 0 },
  ],
  subjects: [makeRanked(), OWN_RANKED, UNRANKED],
  dimensions: [],
  history: [makeAnalysis()],
  ...over,
});

export const makeScore = (over: Partial<BusinessScore> = {}): BusinessScore => ({
  business_id: 'b1',
  business_name: 'Pods',
  overall: 72,
  rank: 1,
  ranked: 5,
  coverage_pct: 85.5,
  own_score: 55.4,
  dimensions: scoresOf({ REACH: 90, ENGAGEMENT: 45, WEB: 10 }),
  ...over,
});

export const makeDetail = (over: Partial<Detail> = {}): Detail => ({
  competitor: makeCompetitor(),
  sources: [makeSource()],
  scores: [makeScore()],
  audience_trend: { days: ['2026-11-29', '2026-11-30'], followers: [12000, 12400] },
  ...over,
});

export const makeSuggestion = (over: Partial<Suggestion> = {}): Suggestion => ({
  id: 's1',
  business_id: 'b1',
  business_name: 'Pods',
  title: 'Post a recap reel after every pod',
  detail: 'Film ten seconds of each pod.',
  why: 'Misfits gets most of its views there.',
  area: 'CONTENT',
  impact: 'HIGH',
  effort: 'LOW',
  status: 'NEW',
  origin: 'FOUND',
  competitor_names: ['Misfits', 'Playo'],
  evidence: [{ label: 'Sunday recap', url: 'https://www.instagram.com/p/abc/' }],
  assignee_id: 'u7',
  assignee_name: 'Asha Rao',
  due_at: '2026-12-10T06:30:00.000Z',
  note: 'Start in Lucknow',
  times_suggested: 2,
  created_at: '2026-11-29T06:00:00.000Z',
  ...over,
});

export const makeCandidate = (over: Partial<Candidate> = {}): Candidate => ({
  id: 'k1',
  name: 'Playo',
  website: 'https://www.playo.co/',
  links: ['https://www.instagram.com/playo/', 'https://www.playo.co/'],
  city: 'Bengaluru',
  why: 'Sports games with strangers',
  fit_score: 88,
  status: 'NEW',
  created_at: '2026-11-30T06:00:00.000Z',
  ...over,
});

export const makeSearch = (over: Partial<Search> = {}): Search => ({
  id: 'q1',
  brief: 'Sports meetups in Lucknow',
  status: 'DONE',
  found: 9,
  added: 4,
  error: '',
  created_at: '2026-11-30T06:00:00.000Z',
  ...over,
});

export const makeSettings = (over: Partial<Settings> = {}): Settings => ({
  sync_enabled: true,
  sync_every_hours: 24,
  posts_per_source: 25,
  pages_per_site: 8,
  read_whatsapp: true,
  messages_per_group: 100,
  auto_attach_links: true,
  retention_days: 180,
  analysis_enabled: true,
  analysis_every_days: 7,
  suggestions_per_analysis: 8,
  discovery_enabled: false,
  discovery_every_days: 14,
  candidates_per_search: 15,
  intel_index: true,
  intel_own_knowledge: false,
  weights: WEIGHTS,
  search_ready: true,
  instagram_ready: true,
  youtube_ready: true,
  whatsapp_ready: true,
  intel_documents: 3,
  ...over,
});

export const GROUPS: WhatsappGroup[] = [
  { jid: '1@g.us', name: 'Lucknow footballers', members: 1240 },
  { jid: '2@g.us', name: 'Lucknow runners', members: 88 },
];

export const ACCOUNTS: OwnAccount[] = [
  { id: 'acc1', platform: 'INSTAGRAM', name: 'Duncit', handle: 'duncit.app', followers: 900 },
  { id: 'acc2', platform: 'YOUTUBE', name: '', handle: '@duncit', followers: 40 },
];

export const PEOPLE = [
  { id: 'u7', name: 'Asha Rao', email: 'asha@duncit.com', is_admin: false },
  { id: 'u8', name: '', email: 'new.hire@duncit.com', is_admin: true },
];

/* ------------------------------------------- what the server would answer */

const typed = <T extends object>(typename: string, value: T) => ({ __typename: typename, ...value });
const typedAll = <T extends object>(typename: string, values: readonly T[]) => values.map((value) => typed(typename, value));

const weightsGql = (weights: readonly WeightRow[]) => typedAll('CompetitorWeight', weights);
const businessGql = (business: Business) => typed('CompetitorBusiness', { ...business, weights: business.weights && weightsGql(business.weights) });
const rowGql = (row: CompetitorRow) => typed('Competitor', row);
const sourceGql = (source: Source) =>
  typed('CompetitorSource', {
    ...source,
    profile: typed('CompetitorSourceProfile', source.profile),
    metrics: typed('CompetitorSourceMetrics', source.metrics),
    checks: typedAll('CompetitorCheck', source.checks),
  });
const itemGql = (item: Item) => typed('CompetitorItem', item);
const dimensionsGql = (dimensions: readonly DimensionScore[]) => typedAll('CompetitorDimensionScore', dimensions);
const rankedGql = (ranked: Ranked) => typed('CompetitorRanked', { ...ranked, dimensions: dimensionsGql(ranked.dimensions), metrics: typed('CompetitorMetrics', ranked.metrics) });
const evidenceGql = (evidence: Suggestion['evidence']) => typedAll('CompetitorEvidence', evidence);
const analysisGql = (analysis: Analysis) =>
  typed('CompetitorAnalysis', { ...analysis, points: analysis.points.map((point) => typed('CompetitorPoint', { ...point, evidence: evidenceGql(point.evidence) })) });
const suggestionGql = (suggestion: Suggestion) => typed('CompetitorSuggestion', { ...suggestion, evidence: evidenceGql(suggestion.evidence) });
const settingsGql = (settings: Settings) => typed('CompetitorSettings', { ...settings, weights: weightsGql(settings.weights) });
const gapsGql = (gaps: Comparison['dimensions']) => typedAll('CompetitorDimensionGap', gaps);

const dashboardGql = (dashboard: Dashboard) =>
  typed('CompetitorDashboard', {
    business: dashboard.business && typed('CompetitorBusiness', dashboard.business),
    businesses: typedAll('CompetitorBusinessRow', dashboard.businesses),
    totals: typed('CompetitorTotals', dashboard.totals),
    ranking: dashboard.ranking.map(rankedGql),
    dimensions: gapsGql(dashboard.dimensions),
    score_trend: typed('CompetitorScoreTrend', dashboard.score_trend),
    audience_trend: typed('CompetitorAudienceTrend', dashboard.audience_trend),
    audience: typedAll('CompetitorAudienceShare', dashboard.audience),
    source_kinds: typedAll('CompetitorKindCount', dashboard.source_kinds),
    top_items: dashboard.top_items.map(itemGql),
    latest_analysis: dashboard.latest_analysis && typed('CompetitorAnalysis', dashboard.latest_analysis),
  });

const comparisonGql = (comparison: Comparison) =>
  typed('CompetitorComparison', {
    business: businessGql(comparison.business),
    weights: weightsGql(comparison.weights),
    subjects: comparison.subjects.map(rankedGql),
    dimensions: gapsGql(comparison.dimensions),
    history: comparison.history.map(analysisGql),
  });

const detailGql = (detail: Detail) =>
  typed('CompetitorDetail', {
    competitor: typed('Competitor', { ...detail.competitor, context: detail.competitor.context && typed('CompetitorContext', detail.competitor.context) }),
    sources: detail.sources.map(sourceGql),
    scores: detail.scores.map((score) => typed('CompetitorBusinessScore', { ...score, dimensions: dimensionsGql(score.dimensions) })),
    audience_trend: typed('CompetitorFollowerTrend', detail.audience_trend),
  });

const pageGql = <T extends object>(typename: string, rows: readonly T[]) => typed(typename, { total: rows.length, rows });

/* -------------------------------------------------------- Apollo responses */

export type Asked = Record<string, unknown>[];

interface Answer {
  /** Answer with this error instead. */
  failWith?: string;
  /** What was asked for is added here, in order. */
  asked?: Asked;
  /** Answer only this many times, so the next answer of the same question takes over. */
  times?: number;
  /** Never answer within a test: the page stays as it is while it waits. */
  waits?: boolean;
}

const NEVER_MS = 600_000;

/** Answers one operation, whatever it was asked with, as often as it is asked. */
const answer = (query: DocumentNode, field: string, value: unknown, { failWith, asked, times, waits }: Answer = {}): MockedResponse => ({
  request: { query, variables: () => true },
  maxUsageCount: times ?? Number.POSITIVE_INFINITY,
  delay: waits ? NEVER_MS : 0,
  result: (variables) => {
    asked?.push(variables);
    return failWith ? { errors: [new GraphQLError(failWith)] } : { data: { [field]: value } };
  },
});

export const businessesMock = (businesses: Business[] = [makeBusiness(), STORE], options?: Answer) => answer(Q.COMPETITOR_BUSINESSES, 'competitorBusinesses', businesses.map(businessGql), options);
export const dashboardMock = (dashboard = makeDashboard(), options?: Answer) => answer(Q.COMPETITOR_DASHBOARD, 'competitorDashboard', dashboardGql(dashboard), options);
export const trackedMock = (rows: CompetitorRow[] = [makeCompetitorRow()], options?: Answer) => answer(Q.COMPETITORS_TABLE, 'competitorsTable', pageGql('CompetitorPage', rows.map(rowGql)), options);
/** The server answers the list with nothing at all: no rows, and no error either. */
export const trackedNothingMock = (asked: Asked): MockedResponse => ({
  request: { query: Q.COMPETITORS_TABLE, variables: () => true },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: (variables) => {
    asked.push(variables);
    return { data: null };
  },
});
export const detailMock = (detail = makeDetail(), options?: Answer) => answer(Q.COMPETITOR_DETAIL, 'competitorDetail', detailGql(detail), options);
export const itemsMock = (items: Item[] = [makeItem()], options?: Answer) => answer(Q.COMPETITOR_ITEMS_TABLE, 'competitorItemsTable', pageGql('CompetitorItemPage', items.map(itemGql)), options);
export const comparisonMock = (comparison = makeComparison(), options?: Answer) => answer(Q.COMPETITOR_COMPARISON, 'competitorComparison', comparisonGql(comparison), options);
export const suggestionsMock = (rows: Suggestion[] = [makeSuggestion()], options?: Answer) =>
  answer(Q.COMPETITOR_SUGGESTIONS_TABLE, 'competitorSuggestionsTable', pageGql('CompetitorSuggestionPage', rows.map(suggestionGql)), options);
export const candidatesMock = (rows: Candidate[] = [makeCandidate()], options?: Answer) =>
  answer(Q.COMPETITOR_CANDIDATES_TABLE, 'competitorCandidatesTable', pageGql('CompetitorCandidatePage', typedAll('CompetitorCandidate', rows)), options);
export const searchesMock = (searches: Search[] = [makeSearch()], options?: Answer) => answer(Q.COMPETITOR_SEARCHES, 'competitorSearches', typedAll('CompetitorSearch', searches), options);
export const ownSourcesMock = (sources: Source[] = [makeSource({ owner: 'OWN', owner_id: 'b1' })], options?: Answer) => answer(Q.COMPETITOR_OWN_SOURCES, 'competitorOwnSources', sources.map(sourceGql), options);
export const settingsMock = (settings = makeSettings(), options?: Answer) => answer(Q.COMPETITOR_SETTINGS, 'competitorSettings', settingsGql(settings), options);
export const groupsMock = (groups: WhatsappGroup[] = GROUPS, options?: Answer) => answer(Q.COMPETITOR_WHATSAPP_GROUPS, 'competitorWhatsappGroups', typedAll('CompetitorWhatsappGroup', groups), options);
export const accountsMock = (accounts: OwnAccount[] = ACCOUNTS, options?: Answer) => answer(Q.COMPETITOR_OWN_ACCOUNTS, 'competitorOwnAccounts', typedAll('CompetitorOwnAccount', accounts), options);
export const peopleMock = (people = PEOPLE, options?: Answer) => answer(AUDIENCE_LIST_OWNERS, 'audienceListOwners', typedAll('AudienceListOwner', people), options);

export const saveBusinessMock = (business = makeBusiness(), options?: Answer) => answer(Q.SAVE_COMPETITOR_BUSINESS, 'saveCompetitorBusiness', businessGql(business), options);
export const deleteBusinessMock = (options?: Answer) => answer(Q.DELETE_COMPETITOR_BUSINESS, 'deleteCompetitorBusiness', true, options);
export const createCompetitorMock = (row = makeCompetitorRow(), options?: Answer) => answer(Q.CREATE_COMPETITOR, 'createCompetitor', rowGql(row), options);
export const updateCompetitorMock = (competitor = makeCompetitor(), options?: Answer) => {
  const { context: _context, context_error: _reason, ...row } = competitor;
  return answer(Q.UPDATE_COMPETITOR, 'updateCompetitor', rowGql(row), options);
};
export const deleteCompetitorMock = (options?: Answer) => answer(Q.DELETE_COMPETITOR, 'deleteCompetitor', true, options);
export const addSourceMock = (source = makeSource(), options?: Answer) => answer(Q.ADD_COMPETITOR_SOURCE, 'addCompetitorSource', sourceGql(source), options);
export const updateSourceMock = (source = makeSource(), options?: Answer) => answer(Q.UPDATE_COMPETITOR_SOURCE, 'updateCompetitorSource', sourceGql(source), options);
export const removeSourceMock = (options?: Answer) => answer(Q.REMOVE_COMPETITOR_SOURCE, 'removeCompetitorSource', true, options);
export const syncMock = (options?: Answer) => answer(Q.SYNC_COMPETITOR, 'syncCompetitor', typed('Competitor', { id: 'c1', syncing: true }), options);
export const syncBusinessMock = (options?: Answer) => answer(Q.SYNC_COMPETITOR_BUSINESS, 'syncCompetitorBusiness', typed('CompetitorBusiness', { id: 'b1', syncing: true }), options);
export const compareMock = (options?: Answer) => answer(Q.RUN_COMPETITOR_ANALYSIS, 'runCompetitorAnalysis', typed('CompetitorBusiness', { id: 'b1', comparing: true }), options);
export const startSearchMock = (search = makeSearch({ status: 'RUNNING', id: 'q2' }), options?: Answer) => answer(Q.START_COMPETITOR_SEARCH, 'startCompetitorSearch', typed('CompetitorSearch', search), options);
export const addCandidateMock = (options?: Answer) => answer(Q.ADD_COMPETITOR_CANDIDATE, 'addCompetitorCandidate', typed('Competitor', { id: 'c5', name: 'Playo' }), options);
export const dismissCandidatesMock = (options?: Answer) => answer(Q.DISMISS_COMPETITOR_CANDIDATES, 'dismissCompetitorCandidates', 1, options);
export const createSuggestionMock = (suggestion = makeSuggestion(), options?: Answer) => answer(Q.CREATE_COMPETITOR_SUGGESTION, 'createCompetitorSuggestion', suggestionGql(suggestion), options);
export const updateSuggestionsMock = (rows: Suggestion[] = [makeSuggestion()], options?: Answer) => answer(Q.UPDATE_COMPETITOR_SUGGESTIONS, 'updateCompetitorSuggestions', rows.map(suggestionGql), options);
export const deleteSuggestionMock = (options?: Answer) => answer(Q.DELETE_COMPETITOR_SUGGESTION, 'deleteCompetitorSuggestion', true, options);
export const updateSettingsMock = (settings = makeSettings(), options?: Answer) => answer(Q.UPDATE_COMPETITOR_SETTINGS, 'updateCompetitorSettings', settingsGql(settings), options);

/* ------------------------------------------------------------ the helpers */

/** What the guide kit remembers once every tour of the section has been shown to u1. */
export const seeTours = () =>
  localStorage.setItem('duncit.tours.completed.u1', JSON.stringify(['dashboard', 'list', 'analysis', 'suggestions', 'settings'].map((page) => `marketing.competitors.${page}`)));

type Style = { background?: string } | undefined;
interface TableProps {
  tableId?: string;
  ariaLabel?: string;
  columns: { field: string; headerName?: string }[];
  fetchRows: (query: object) => Promise<{ rows: object[]; total: number }>;
  getRowId: (row: object) => string;
  getRowStyle?: (row: object) => Style;
  defaultSort?: { field: string; dir: 'asc' | 'desc' };
}

const sources = new WeakMap<object, number>();
let lastSource = 0;
/** One number to each row source: a new one is read again, as in production. */
const sourceId = (fetchRows: object): number => {
  const known = sources.get(fetchRows);
  if (known !== undefined) return known;
  lastSource += 1;
  sources.set(fetchRows, lastSource);
  return lastSource;
};

/**
 * `@duncit/table` for the Competitors specs: its own columns, menus, searching,
 * sorting and GraphQL fetch are the real ones, and only the grid is the shared
 * stand-in. The stand-in is asked as production asks (the default sort, a page,
 * no filter), a button to each column sorts by it, `data-tinted` names the rows
 * that were given a background, and `data-source` the server query the table's
 * own tools (GET API, bulk delete, change log) work on.
 */
export async function competitorTable() {
  const [standIn, cells, client, apollo, tools] = await Promise.all([
    import('../unit-tests/table-mock'),
    import('../../../../packages/table/src/cells'),
    import('../../../../packages/table/src/clientFetch'),
    import('../../../../packages/table/src/apolloFetch'),
    import('../../../../packages/table/src/tableApi/source'),
  ]);
  const Grid = standIn.DuncitTable as unknown as ComponentType<TableProps>;

  function DuncitTable(props: Readonly<TableProps>): ReactNode {
    const { ariaLabel, columns, fetchRows, getRowId, getRowStyle, defaultSort } = props;
    const [sort, setSort] = useState<{ field: string; dir: 'asc' | 'desc' } | null>(defaultSort ?? null);
    const [tinted, setTinted] = useState('');
    const read = async (query: object) => {
      const page = await fetchRows({ search: '', page: 1, pageSize: 25, sortBy: sort?.field ?? null, sortDir: sort?.dir ?? 'asc', filters: [], ...query });
      setTinted(page.rows.filter((row) => getRowStyle?.(row)?.background).map(getRowId).join(' '));
      return page;
    };
    return createElement(
      'section',
      { 'aria-label': ariaLabel, 'data-tinted': tinted, 'data-source': tools.tableApiSourceOf(fetchRows as Parameters<typeof tools.tableApiSourceOf>[0])?.resultKey },
      columns.map(({ field, headerName }) => createElement('button', { key: field, type: 'button', onClick: () => setSort({ field, dir: 'asc' }) }, `Sort by ${headerName ?? field}`)),
      createElement(Grid, { ...props, key: `${sourceId(fetchRows)}-${sort?.field}`, fetchRows: read }),
    );
  }

  return { ...standIn, ...cells, clientTableFetch: client.clientTableFetch, makeApolloTableFetch: apollo.makeApolloTableFetch, useApolloTableFetch: apollo.useApolloTableFetch, DuncitTable };
}
