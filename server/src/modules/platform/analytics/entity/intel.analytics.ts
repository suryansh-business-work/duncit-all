import { APPROVAL_STATUSES } from '@modules/ai/intel/approvals/intelApproval.model';
import type { ConnectorStatus } from '@modules/ai/intel/connectors/intelConnector.model';
import { INDEX_SCOPES, INTEL_SOURCES } from '@modules/ai/intel/intel.constants';
import type { MediaIndexStatus } from '@modules/ai/intel/media/intelMedia.model';
import type { SyncRunStatus } from '@modules/ai/intel/sync/intelSyncRun.model';
import type { AnalyticsWindow } from './window';
import { consoleLink } from './links';
import { bothPeriods, countOf, splitPeriod, sumBy } from './aggregates';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  tally,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { loadIntel, type ConnectorRow, type DocumentGroup, type IntelData, type IntelDay } from './intel.data';

/**
 * Analytics > Duncit Intel: how much company knowledge is indexed and from
 * where, whether the syncs that keep it fresh work, how much staff ask it and
 * whether it answers, and the changes it proposed that wait for a person.
 */

const PAGE = consoleLink('intel', '/knowledge');
const SYNC = consoleLink('intel', '/sync');
const APPROVALS = consoleLink('intel', '/approvals');
const MEDIA = consoleLink('intel', '/media');
const AUDIT = consoleLink('intel', '/setting/audit');
const HEALTH = consoleLink('intel', '/setting/health');

const RUN_STATUSES: SyncRunStatus[] = ['SUCCESS', 'PARTIAL', 'FAILED', 'SKIPPED', 'QUEUED', 'RUNNING'];
const FILE_STATUSES: MediaIndexStatus[] = ['INDEXED', 'PENDING', 'INDEXING', 'FAILED', 'SKIPPED'];
const CONNECTOR_STATUSES: ConnectorStatus[] = ['OK', 'SYNCING', 'IDLE', 'ERROR'];

function periodFigures(data: IntelData, window: AnalyticsWindow) {
  const day = (valueOf: (row: IntelDay) => number) => splitPeriod(data.days, window, valueOf);
  return {
    questions: day((row) => row.questions),
    failedAnswers: day((row) => row.failed_answers),
    syncs: day((row) => row.syncs),
    failedSyncs: day((row) => row.failed_syncs),
    people: bothPeriods(data.people),
    added: splitPeriod(data.added, window, countOf),
    asked: splitPeriod(data.asked, window, countOf),
  };
}

type Figures = ReturnType<typeof periodFigures>;

const inStatus = (documents: readonly DocumentGroup[], status: string) =>
  total(documents.filter((row) => row._id.status === status).map((row) => row.count));

function intelKpis(data: IntelData, figures: Figures): AnalyticsKpi[] {
  const { questions, failedAnswers, syncs, failedSyncs, people, added, asked } = figures;
  const { connectors: runs } = data.runs;
  const syncTime = mean(total(runs.map((row) => row.ms)), total(runs.map((row) => row.timed)));
  const broken = data.connectors.filter((row) => row.status === 'ERROR').length;
  const worse = { higherIsBetter: false };
  return [
    kpi('itl_documents', inStatus(data.documents, 'INDEXED'), null),
    kpi('itl_documents_new', added.now, added.before),
    kpi('itl_documents_failed', inStatus(data.documents, 'FAILED'), null, worse),
    kpi('itl_questions', questions.now, questions.before, { link: AUDIT }),
    kpi('itl_people', people.now, people.before, { link: AUDIT }),
    kpi('itl_failed_answers', failedAnswers.now, failedAnswers.before, { ...worse, link: AUDIT }),
    kpi('itl_syncs', syncs.now, syncs.before, { link: SYNC }),
    kpi(
      'itl_sync_success_rate',
      pct(syncs.now - failedSyncs.now, syncs.now),
      pct(syncs.before - failedSyncs.before, syncs.before),
      { format: 'PERCENT', link: SYNC }
    ),
    kpi('itl_sync_time', syncTime, null, { ...worse, format: 'DURATION', link: SYNC }),
    kpi('itl_approvals', asked.now, asked.before, { link: APPROVALS }),
    kpi('itl_approvals_pending', data.pending, null, { ...worse, link: APPROVALS }),
    kpi('itl_connectors_error', broken, null, { ...worse, link: HEALTH }),
  ];
}

function intelTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const { questions, failedAnswers, syncs, failedSyncs, added } = figures;
  const use = [
    { key: 'itl_questions', values: questions.series },
    { key: 'itl_failed_answers', values: failedAnswers.series },
  ];
  const runs = [
    { key: 'itl_sync_ok', values: syncs.series.map((value, index) => value - failedSyncs.series[index]) },
    { key: 'itl_sync_failed', values: failedSyncs.series },
  ];
  return [
    trend('itl_use', window, use, 'COUNT', AUDIT),
    trend('itl_syncs', window, runs, 'COUNT', SYNC),
    trend('itl_documents_new', window, [{ key: 'itl_documents_new', values: added.series }]),
  ];
}

const documentsBy = (documents: readonly DocumentGroup[], keyOf: (row: DocumentGroup) => string) =>
  sumBy(
    documents.filter((row) => row._id.status === 'INDEXED'),
    keyOf,
    (row) => row.count
  );

function intelBreakdowns(data: IntelData): AnalyticsBreakdown[] {
  const bySource = documentsBy(data.documents, (row) => row._id.source);
  const byScope = documentsBy(data.documents, (row) => row._id.scope);
  const states = tally(data.connectors.map((row) => row.status));
  const now = { scope: 'ALL_TIME' } as const;
  const steps = { ...now, ordered: true };
  return [
    breakdown('itl_docs_by_source', fixedSlices(INTEL_SOURCES, bySource), now),
    breakdown('itl_docs_by_scope', fixedSlices(INDEX_SCOPES, byScope), now),
    breakdown('itl_run_results', fixedSlices(RUN_STATUSES, countMap(data.runs.results)), { ...steps, link: SYNC }),
    breakdown('itl_approval_status', fixedSlices(APPROVAL_STATUSES, countMap(data.byStatus)), { ordered: true, link: APPROVALS }),
    breakdown('itl_files', fixedSlices(FILE_STATUSES, countMap(data.files)), { ...steps, link: MEDIA }),
    breakdown('itl_connector_states', fixedSlices(CONNECTOR_STATUSES, states), { ...steps, link: SYNC }),
  ];
}

/** A mailbox is named by its address in the console; here it is only "Gmail". */
const connectorName = (row: ConnectorRow) => (row.kind === 'GMAIL' ? 'Gmail' : row.name);

/** The connectors with the most documents, and how their kept sync runs went. */
function connectorLeaderboard({ connectors, runs }: IntelData): AnalyticsLeaderboard {
  const byId = new Map(runs.connectors.map((row) => [row._id, row]));
  return {
    key: 'itl_top_connectors',
    columns: [
      { key: 'itl_connector_documents', format: 'COUNT' },
      { key: 'itl_connector_runs', format: 'COUNT' },
      { key: 'itl_connector_failed', format: 'COUNT' },
      { key: 'itl_connector_written', format: 'COUNT' },
      { key: 'itl_connector_time', format: 'DURATION' },
    ],
    rows: [...connectors]
      .sort((a, b) => b.indexed_count - a.indexed_count || a.name.localeCompare(b.name))
      .slice(0, 10)
      .map((row) => {
        const own = byId.get(String(row._id));
        return {
          id: String(row._id),
          name: connectorName(row),
          caption: null,
          values: [
            row.indexed_count,
            own?.runs ?? 0,
            own?.failed ?? 0,
            own?.indexed ?? 0,
            own?.timed ? mean(own.ms, own.timed) : null,
          ],
        };
      }),
    link: SYNC,
  };
}

export async function intelAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadIntel(window);
  const figures = periodFigures(data, window);
  const sections: EntityAnalyticsSections = {
    kpis: intelKpis(data, figures),
    trends: intelTrends(figures, window),
    breakdowns: intelBreakdowns(data),
    leaderboard: connectorLeaderboard(data),
  };
  return linkEverything(sections, PAGE);
}
