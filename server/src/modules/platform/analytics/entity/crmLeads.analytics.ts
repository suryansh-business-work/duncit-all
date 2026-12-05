import { CRM_LEAD_ENTITY_TYPES, HOST_LEAD_STATUSES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { CANDIDATE_STATUSES } from '@modules/crm/leadResearch/leadResearch.model';
import { mergeOrder } from '@modules/crm/leadStage/leadFunnel.merge';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { consoleLink } from './links';
import { userNames } from './lookups';
import type { AnalyticsWindow } from './window';
import { countOf, splitPeriod, sumBy, type PeriodTotals, type Tally } from './aggregates';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  topSlices,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsSlice,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  countLeadsOnDuncit,
  countWhatsappLeads,
  loadLeads,
  loadResearch,
  mergeOwners,
  type LeadCollection,
  type LeadDay,
  type LeadLive,
} from './crmLeads.data';

/**
 * Analytics > CRM Leads: venue, host, brand, creator and community leads
 * together, and every lead the CRM holds (WhatsApp leads too) in one total. How many arrive, where they come from, how good they are, who
 * works on them, how many are won, and what Lead Research finds.
 */

const HOME = consoleLink('crm', '/');
const QUALITY = consoleLink('crm', '/lead-quality/analytics');
const RESEARCH = consoleLink('crm', '/lead-research');
const FOLLOW_UPS = consoleLink('crm', '/reminders');
const DASHBOARD = consoleLink('crm', '/leads-dashboard');

/** Every lead the CRM holds: the five lead types, then the WhatsApp leads of CRM › Leads › User Leads. */
const WHATSAPP_LEAD = 'WHATSAPP_LEAD';
const TOTAL_KEYS = [...CRM_LEAD_ENTITY_TYPES, WHATSAPP_LEAD];

const BANDS = ['0', '1', '2', '3', '4'];
const OWNER_COLUMNS = ['lead_owner_added', 'lead_owner_open', 'lead_owner_won', 'lead_owner_late'];
/** The types with a trend line of their own; brand, creator and community leads share the third. */
const OWN_LINE: ReadonlySet<CrmLeadEntityType> = new Set<CrmLeadEntityType>(['VENUE_LEAD', 'HOST_LEAD']);
/** The built-in stages: their slices keep the translated label every client already has. */
const BUILT_IN_STATUSES: ReadonlySet<string> = new Set(HOST_LEAD_STATUSES);

/** Every lead type's configured stages, each name once, in an order every type agrees with. */
async function stageNames(): Promise<string[]> {
  const lists = await Promise.all(CRM_LEAD_ENTITY_TYPES.map((type) => leadStageService.names(type)));
  return mergeOrder(lists);
}

/** One slice per stage; a stage added in Settings is named by itself, as nothing translates it. */
const stageSlices = (names: readonly string[], counts: ReadonlyMap<string, number>): AnalyticsSlice[] =>
  names.map((key) => ({ key, label: BUILT_IN_STATUSES.has(key) ? null : key, value: counts.get(key) ?? 0 }));

type Research = Awaited<ReturnType<typeof loadResearch>>;

/** Every lead of each type whenever it was added (the stage tally reads them all), and the WhatsApp leads. */
function allTimeByType(collections: readonly LeadCollection[], whatsapp: number): Map<string, number> {
  const counts = new Map<string, number>(collections.map((item) => [item.type, total(item.statuses.map((row) => row.count))]));
  counts.set(WHATSAPP_LEAD, whatsapp);
  return counts;
}

/** One number of the leads added per day, for this period and the one before. */
const added = (collections: readonly LeadCollection[], window: AnalyticsWindow, valueOf: (row: LeadDay) => number) =>
  splitPeriod(
    collections.flatMap((item) => item.days),
    window,
    valueOf
  );

function leadFigures(collections: readonly LeadCollection[], window: AnalyticsWindow) {
  const sum = (valueOf: (row: LeadDay) => number) => added(collections, window, valueOf);
  return {
    leads: sum((row) => row.leads),
    won: sum((row) => row.won),
    scored: sum((row) => row.scored),
    score: sum((row) => row.score_sum),
    qualified: sum((row) => row.qualified),
  };
}

function researchFigures(research: Research, window: AnalyticsWindow) {
  return {
    found: splitPeriod(research.found, window, countOf),
    added: splitPeriod(research.decided, window, (row) => row.added),
    rejected: splitPeriod(research.decided, window, (row) => row.rejected),
  };
}

type LeadFigures = ReturnType<typeof leadFigures>;
type ResearchFigures = ReturnType<typeof researchFigures>;

const rate = (part: PeriodTotals, whole: PeriodTotals) =>
  [pct(part.now, whole.now), pct(part.before, whole.before)] as const;

function leadKpis(
  collections: readonly LeadCollection[],
  figures: LeadFigures,
  found: ResearchFigures,
  waiting: number,
  onDuncit: number,
  allTime: number
): AnalyticsKpi[] {
  const { leads, won, scored, score, qualified } = figures;
  const live = (valueOf: (row: LeadLive) => number) => total(collections.flatMap((item) => item.live).map(valueOf));
  const backlog = { higherIsBetter: false, link: HOME };
  return [
    kpi('lead_total', allTime, null, { link: DASHBOARD }),
    kpi('lead_new', leads.now, leads.before, { link: HOME }),
    kpi('lead_open', live((row) => row.open), null, { link: HOME }),
    kpi('lead_won_rate', ...rate(won, leads), { format: 'PERCENT', link: HOME }),
    kpi('lead_quality_score', mean(score.now, scored.now), mean(score.before, scored.before), {
      format: 'DECIMAL',
      link: QUALITY,
    }),
    kpi('lead_qualified_rate', ...rate(qualified, scored), { format: 'PERCENT', link: QUALITY }),
    kpi('lead_unassigned', live((row) => row.unassigned), null, backlog),
    kpi('lead_high_priority', live((row) => row.high_priority), null, { link: HOME }),
    kpi('lead_late_follow_ups', live((row) => row.late), null, { ...backlog, link: FOLLOW_UPS }),
    kpi('lead_on_duncit', onDuncit, null, { link: HOME }),
    kpi('lead_candidates', found.found.now, found.found.before, { link: RESEARCH }),
    kpi('lead_candidates_added', found.added.now, found.added.before, { link: RESEARCH }),
    kpi('lead_research_queue', waiting, null, { ...backlog, link: RESEARCH }),
  ];
}

function leadTrends(
  collections: readonly LeadCollection[],
  figures: LeadFigures,
  found: ResearchFigures,
  window: AnalyticsWindow
): AnalyticsTrend[] {
  const ofTypes = (wanted: (type: CrmLeadEntityType) => boolean) =>
    added(
      collections.filter((item) => wanted(item.type)),
      window,
      (row) => row.leads
    ).series;
  return [
    trend('lead_added', window, [
      { key: 'lead_new', values: figures.leads.series },
      { key: 'lead_qualified', values: figures.qualified.series },
      { key: 'lead_won', values: figures.won.series },
    ]),
    trend('lead_by_kind', window, [
      { key: 'lead_venue', values: ofTypes((type) => type === 'VENUE_LEAD') },
      { key: 'lead_host', values: ofTypes((type) => type === 'HOST_LEAD') },
      { key: 'lead_other', values: ofTypes((type) => !OWN_LINE.has(type)) },
    ]),
    trend(
      'lead_research',
      window,
      [
        { key: 'lead_candidates', values: found.found.series },
        { key: 'lead_candidates_added', values: found.added.series },
        { key: 'lead_candidates_rejected', values: found.rejected.series },
      ],
      'COUNT',
      RESEARCH
    ),
  ];
}

/** Values typed or picked on the lead (a city, a source), each named by itself; a blank one is "not set". */
function namedSlices(rows: readonly Tally[]): AnalyticsSlice[] {
  const counts = sumBy(
    rows,
    (row) => row._id || 'none',
    (row) => row.count
  );
  const names = [...counts.keys()].filter((key) => key !== 'none');
  return topSlices(counts, new Map(names.map((name) => [name, name])));
}

function leadBreakdowns(
  collections: readonly LeadCollection[],
  window: AnalyticsWindow,
  research: Research,
  stages: readonly string[],
  allTime: ReadonlyMap<string, number>
): AnalyticsBreakdown[] {
  const perType = new Map<string, number>(
    collections.map((item) => [item.type, added([item], window, (row) => row.leads).now])
  );
  const perStatus = sumBy(
    collections.flatMap((item) => item.statuses),
    (row) => row._id,
    (row) => row.count
  );
  const perBand = sumBy(
    collections.flatMap((item) => item.bands),
    (row) => String(row._id),
    (row) => row.count
  );
  const standing = { scope: 'ALL_TIME', ordered: true } as const;
  return [
    breakdown('lead_by_type', fixedSlices(CRM_LEAD_ENTITY_TYPES, perType)),
    breakdown('lead_total_by_type', fixedSlices(TOTAL_KEYS, allTime), { scope: 'ALL_TIME', link: DASHBOARD }),
    breakdown('lead_by_status', stageSlices(stages, perStatus), standing),
    breakdown('lead_by_source', namedSlices(collections.flatMap((item) => item.sources))),
    breakdown('lead_by_city', namedSlices(collections.flatMap((item) => item.cities))),
    breakdown('lead_quality_bands', fixedSlices(BANDS, perBand), { ...standing, link: QUALITY }),
    breakdown('lead_candidate_status', fixedSlices(CANDIDATE_STATUSES, countMap(research.statuses)), {
      ordered: true,
      link: RESEARCH,
    }),
  ];
}

async function ownerLeaderboard(collections: readonly LeadCollection[]): Promise<AnalyticsLeaderboard> {
  const ranked = mergeOwners(collections.flatMap((item) => item.owners))
    .sort((a, b) => b.added - a.added || b.open - a.open || a._id.localeCompare(b._id))
    .slice(0, 10);
  const names = await userNames(ranked.map((row) => row._id));
  return {
    key: 'lead_owners',
    columns: OWNER_COLUMNS.map((key) => ({ key, format: 'COUNT' as const })),
    rows: ranked.map((row) => ({
      id: row._id,
      name: names.get(row._id) || row.name,
      caption: null,
      values: [row.added, row.open, row.won, row.late],
    })),
    link: HOME,
  };
}

export async function crmLeadsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [collections, onDuncit, research, stages, whatsapp] = await Promise.all([
    loadLeads(window, new Date()),
    countLeadsOnDuncit(),
    loadResearch(window),
    stageNames(),
    countWhatsappLeads(),
  ]);
  const allTime = allTimeByType(collections, whatsapp);
  const figures = leadFigures(collections, window);
  const found = researchFigures(research, window);
  return linkEverything(
    {
      kpis: leadKpis(collections, figures, found, research.waiting, onDuncit, total([...allTime.values()])),
      trends: leadTrends(collections, figures, found, window),
      breakdowns: leadBreakdowns(collections, window, research, stages, allTime),
      leaderboard: await ownerLeaderboard(collections),
    },
    HOME
  );
}
