import { IntelApprovalModel, APPROVAL_STATUSES } from '@modules/ai/intel/approvals/intelApproval.model';
import { IntelAuditModel } from '@modules/ai/intel/audit/intelAudit.model';
import { IntelConnectorModel, type IIntelConnector } from '@modules/ai/intel/connectors/intelConnector.model';
import { IntelDocumentModel } from '@modules/ai/intel/index/intelDocument.model';
import { IntelMediaModel } from '@modules/ai/intel/media/intelMedia.model';
import { IntelSyncRunModel } from '@modules/ai/intel/sync/intelSyncRun.model';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import {
  distinctPerPeriod,
  perDay,
  tallyOf,
  whenTrue,
  type CountRow,
  type PeriodCount,
  type PeriodDayKey,
  type Tally,
} from './aggregates';

/**
 * What the Duncit Intel analytics page reads: the document registry, the audit
 * trail (one row per answered question and per sync that ended), the sync runs
 * still kept, the changes waiting for approval, the files and the connectors.
 * No chat, document, file or request text is read. A chat is its owner's alone.
 */

/** The audit row an answer leaves, whether or not it worked. */
const ANSWERED = 'chat.turn';
/** The audit rows a sync leaves when it ends, one per way of reading the source. */
const SYNCED = ['sync.full', 'sync.incremental'];
/** How long the console keeps a sync run (the TTL on intel_sync_runs). The audit trail outlives it. */
const RUNS_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

const FAILED = { $eq: ['$status', 'FAILED'] };
const isAnswer = { $eq: ['$action', ANSWERED] };
const isSync = { $in: ['$action', SYNCED] };

export interface IntelDay {
  _id: PeriodDayKey;
  questions: number;
  failed_answers: number;
  syncs: number;
  failed_syncs: number;
}

const loadDays = (window: AnalyticsWindow) =>
  IntelAuditModel.aggregate<IntelDay>([
    { $match: { action: { $in: [ANSWERED, ...SYNCED] } } },
    ...perDay('created_at', window, {
      questions: whenTrue(isAnswer),
      failed_answers: whenTrue({ $and: [isAnswer, FAILED] }),
      syncs: whenTrue(isSync),
      failed_syncs: whenTrue({ $and: [isSync, FAILED] }),
    }),
  ]);

const loadPeople = (window: AnalyticsWindow) =>
  IntelAuditModel.aggregate<PeriodCount>([
    { $match: { action: ANSWERED, user_id: { $ne: null }, ...inEitherPeriod('created_at', window) } },
    ...distinctPerPeriod('$user_id', '$created_at', window),
  ]);

export interface DocumentGroup {
  _id: { source: string; scope: string; status: string };
  count: number;
}

/** Everything in the index now, as Knowledge & Indexes counts it, and what was first indexed in either period. */
const loadDocuments = (window: AnalyticsWindow) =>
  Promise.all([
    IntelDocumentModel.aggregate<DocumentGroup>([
      { $match: { status: { $ne: 'DELETED' } } },
      { $group: { _id: { source: '$source', scope: '$scope', status: '$status' }, count: { $sum: 1 } } },
    ]),
    IntelDocumentModel.aggregate<CountRow>([{ $match: { status: 'INDEXED' } }, ...perDay('created_at', window)]),
  ]);

export interface ConnectorRuns {
  _id: string;
  runs: number;
  failed: number;
  indexed: number;
  /** Summed time of the runs that finished, and how many those are. */
  ms: number;
  timed: number;
}

const FINISHED = { $in: ['$status', ['SUCCESS', 'PARTIAL']] };
const TOOK = { $subtract: ['$finished_at', '$started_at'] };

/** The sync runs still kept, by result and by connector. */
async function loadRuns() {
  const [runs] = await IntelSyncRunModel.aggregate<{ results: Tally[]; connectors: ConnectorRuns[] }>([
    { $match: { created_at: { $gte: new Date(Date.now() - RUNS_KEPT_MS) } } },
    {
      $facet: {
        results: [tallyOf('$status')],
        connectors: [
          {
            $group: {
              _id: '$connector_id',
              runs: { $sum: 1 },
              failed: whenTrue(FAILED),
              indexed: { $sum: '$stats.indexed' },
              ms: { $sum: { $cond: [FINISHED, TOOK, 0] } },
              timed: whenTrue(FINISHED),
            },
          },
        ],
      },
    },
  ]);
  return runs;
}

/** Approvals by when they were asked for. Naming the statuses lets the status and date index serve both reads. */
const ASKED = { status: { $in: [...APPROVAL_STATUSES] } };

const loadApprovals = (window: AnalyticsWindow) =>
  Promise.all([
    IntelApprovalModel.aggregate<CountRow>([{ $match: ASKED }, ...perDay('created_at', window)]),
    IntelApprovalModel.aggregate<Tally>([
      { $match: { ...ASKED, created_at: inRange(window.from, window.to) } },
      tallyOf('$status'),
    ]),
    IntelApprovalModel.countDocuments({ status: 'PENDING' }),
  ]);

/** Files in the Media Manager now, by whether they can be searched. A deleted file is not one. */
const loadFiles = () =>
  IntelMediaModel.aggregate<Tally>([{ $match: { deleted_at: null } }, tallyOf('$index_status')]);

export type ConnectorRow = Pick<IIntelConnector, '_id' | 'kind' | 'name' | 'status' | 'indexed_count'>;

const loadConnectors = () =>
  IntelConnectorModel.find({}, { kind: 1, name: 1, status: 1, indexed_count: 1 }).lean<ConnectorRow[]>();

export async function loadIntel(window: AnalyticsWindow) {
  const [days, people, [documents, added], runs, [asked, byStatus, pending], files, connectors] = await Promise.all([
    loadDays(window),
    loadPeople(window),
    loadDocuments(window),
    loadRuns(),
    loadApprovals(window),
    loadFiles(),
    loadConnectors(),
  ]);
  return { days, people, documents, added, runs, asked, byStatus, pending, files, connectors };
}

export type IntelData = Awaited<ReturnType<typeof loadIntel>>;
