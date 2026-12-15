import { Types, type PipelineStage } from 'mongoose';
import { getAppTimeZone } from '@utils/app-time';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { CommunicationLogModel } from '@modules/crm/communicationLog/communicationLog.model';
import { leadFilter } from '@modules/crm/leadStage/leadFunnel.service';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { TableChangeLogModel } from '@modules/platform/tableChangeLog/tableChangeLog.model';
import { periodKeys } from './leadDashboard.pipeline';

/**
 * CRM home › Your recent activity: what one person did in the CRM in a window
 * of days — the calls they placed (and to how many people), the lead stages
 * they moved, and the manual logs they wrote, edited or deleted — in totals
 * and a point per day (or per month past two months) in the admin's time zone.
 */

export interface MyActivityInput {
  /** yyyy-MM-dd, the first day counted. */
  from: string;
  /** yyyy-MM-dd, the last day counted. */
  to: string;
}

export type MyActivityBucket = 'DAY' | 'MONTH';

type Range = { $gte: Date; $lt: Date };
type Tally = { _id: string; n: number };
type CallFacets = { periods: Tally[]; people: Array<{ n: number }> };
type LogTally = { _id: { period: string; type: string }; n: number };
type LeadReader = { aggregate: <T>(pipeline: PipelineStage[]) => Promise<T[]> };

const DAY_MS = 86_400_000;
/** Up to two months a point per day; past that a point per month. */
const DAY_SPAN = 62;
/** The longest window one read covers (the custom range): two years. */
const MAX_SPAN = 731;
/** The activity_log entries a person's manual-log work leaves: a log written, edited, deleted. */
const LOG_TYPES = { NOTE: 'added', NOTE_UPDATED: 'edited', NOTE_DELETED: 'deleted' } as const;
type LogKind = (typeof LOG_TYPES)[keyof typeof LOG_TYPES];

function windowOf(input: MyActivityInput): Range {
  if (!input.from || !input.to) {
    throw leadStageService.stageError('from and to are both needed.', 'BAD_DATE', { field: input.from ? 'to' : 'from' });
  }
  const range = leadFilter({ from: input.from, to: input.to }).created_at as Range;
  if ((range.$lt.getTime() - range.$gte.getTime()) / DAY_MS > MAX_SPAN) {
    throw leadStageService.stageError('The window can be at most two years long.', 'BAD_DATE', { field: 'from' });
  }
  return range;
}

export const bucketOf = (range: Range): MyActivityBucket => ((range.$lt.getTime() - range.$gte.getTime()) / DAY_MS <= DAY_SPAN ? 'DAY' : 'MONTH');

/** The `$dateToString` that names a row's period the way periodKeys names it. */
const periodOf = (field: string, bucket: MyActivityBucket, zone: string) => ({
  $dateToString: { format: bucket === 'DAY' ? '%Y-%m-%d' : '%Y-%m-01', date: field, timezone: zone },
});

async function calls(userId: string, range: Range, bucket: MyActivityBucket, zone: string): Promise<CallFacets> {
  const [row] = await CommunicationLogModel.aggregate<CallFacets>([
    { $match: { created_by: userId, type: 'CALL', direction: 'OUTBOUND', created_at: range } },
    {
      $facet: {
        periods: [{ $group: { _id: periodOf('$created_at', bucket, zone), n: { $sum: 1 } } }],
        people: [{ $match: { contact_value: { $nin: ['', null] } } }, { $group: { _id: '$contact_value' } }, { $count: 'n' }],
      },
    },
  ]);
  return row;
}

async function stageChanges(userId: string, range: Range, bucket: MyActivityBucket, zone: string): Promise<Tally[]> {
  // A change made by someone who is not a stored user has no actor id to match.
  if (!Types.ObjectId.isValid(userId)) return [];
  const collections = CRM_LEAD_ENTITY_TYPES.map((type) => LEAD_MODELS[type].collection.collectionName);
  return TableChangeLogModel.aggregate<Tally>([
    {
      $match: {
        actor_user_id: new Types.ObjectId(userId),
        created_at: range,
        collection_name: { $in: collections },
        field: 'lead_status',
        action: 'UPDATE',
      },
    },
    { $group: { _id: periodOf('$created_at', bucket, zone), n: { $sum: 1 } } },
  ]);
}

async function manualLogs(userId: string, range: Range, bucket: MyActivityBucket, zone: string): Promise<LogTally[]> {
  const mine = { created_by: userId, created_at: range, type: { $in: Object.keys(LOG_TYPES) } };
  const reads = CRM_LEAD_ENTITY_TYPES.map((type) =>
    (LEAD_MODELS[type] as unknown as LeadReader).aggregate<LogTally>([
      { $match: { activity_log: { $elemMatch: mine } } },
      { $project: { activity_log: 1 } },
      { $unwind: '$activity_log' },
      { $match: Object.fromEntries(Object.entries(mine).map(([key, value]) => [`activity_log.${key}`, value])) },
      { $group: { _id: { period: periodOf('$activity_log.created_at', bucket, zone), type: '$activity_log.type' }, n: { $sum: 1 } } },
    ])
  );
  return (await Promise.all(reads)).flat();
}

const countsBy = (rows: Tally[]) => new Map(rows.map((row) => [row._id, row.n]));
const total = (rows: Tally[]) => rows.reduce((sum, row) => sum + row.n, 0);

export const myActivityService = {
  async myActivity(userId: string, input: MyActivityInput, now = new Date()) {
    const range = windowOf(input);
    const bucket = bucketOf(range);
    const zone = getAppTimeZone();
    const [call, stages, logs] = await Promise.all([
      calls(userId, range, bucket, zone),
      stageChanges(userId, range, bucket, zone),
      manualLogs(userId, range, bucket, zone),
    ]);

    const kinds: Record<LogKind, number> = { added: 0, edited: 0, deleted: 0 };
    const logsBy = new Map<string, number>();
    for (const row of logs) {
      logsBy.set(row._id.period, (logsBy.get(row._id.period) ?? 0) + row.n);
      kinds[LOG_TYPES[row._id.type as keyof typeof LOG_TYPES]] += row.n;
    }
    const callsBy = countsBy(call.periods);
    const stagesBy = countsBy(stages);
    // Every row's period is one of these keys: both are named in the same zone from the same window.
    const trend = periodKeys(range.$gte, new Date(range.$lt.getTime() - 1), bucket, zone).map((period) => ({
      period,
      calls: callsBy.get(period) ?? 0,
      status_changes: stagesBy.get(period) ?? 0,
      manual_logs: logsBy.get(period) ?? 0,
    }));
    return {
      from: input.from,
      to: input.to,
      bucket,
      calls: total(call.periods),
      people_called: call.people[0]?.n ?? 0,
      status_changes: total(stages),
      manual_logs: kinds.added + kinds.edited + kinds.deleted,
      manual_logs_added: kinds.added,
      manual_logs_edited: kinds.edited,
      manual_logs_deleted: kinds.deleted,
      trend,
      generated_at: now.toISOString(),
    };
  },
};
