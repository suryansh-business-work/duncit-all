import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { BackgroundJobModel, type LeanBackgroundJob } from '@modules/platform/backgroundJob/backgroundJob.model';
import { recordClickstreamAudit, SYSTEM_ACTOR } from '../audit/clickstreamAudit.recorder';
import { clickstreamEnvironment } from '../clickstream.features';
import { aggregateHeatmapDay } from '../heatmap/clickstreamHeatmap.aggregate';
import { deleteClickstreamBlob } from '../storage/clickstreamBlobs';
import { DATA_TYPE_BY_KEY, type ClickstreamDataType } from './clickstreamDataTypes';
import { matchFor, type DeletionSpec } from './clickstreamDeletion.scope';

/**
 * The background step of a clickstream deletion (backgroundJob kind
 * CLICKSTREAM_DELETE): one batch of one data type per call. Its own file so
 * the job runner can import it without importing the service that starts jobs.
 */

const BATCH = 1_000;
const MAX_DATES = 62;
const RAW_RECOMPUTE_DAYS = 30;
const DAY_MS = 24 * 3_600_000;

export interface DeletionJobParams {
  preview_id: string;
  environment: string;
  spec: DeletionSpec;
  as_of: string;
  types: string[];
  type_index: number;
  dates: string[];
  report: Record<string, { rows: number; files: number; bytes: number }>;
  reason: string;
}

type JobParams = DeletionJobParams;

/** The newest _id a scope fixed at as_of may hold: rows made after the click are never deleted. */
export const capOf = (asOf: Date) => Types.ObjectId.createFromTime(Math.floor(asOf.getTime() / 1000) + 1);

const ymd = (at: Date) => at.toISOString().slice(0, 10);

async function removeFiles(type: ClickstreamDataType, rows: { _id: unknown; file?: string; files?: { name: string }[] }[]) {
  const done: unknown[] = [];
  const failures: { id: string; message: string }[] = [];
  let files = 0;
  for (const row of rows) {
    const names = type.files === 'RECORDING' ? (row.files ?? []).map((file) => file.name) : [row.file ?? ''].filter(Boolean);
    try {
      for (const name of names) await deleteClickstreamBlob(name);
      files += names.length;
      done.push(row._id);
    } catch (error) {
      failures.push({ id: String(row._id), message: error instanceof Error ? error.message.slice(0, 300) : 'File could not be removed' });
    }
  }
  return { done, failures, files };
}

/** One batch of one data type; answers whether there is more to do. */
export async function clickstreamDeleteStep(job: LeanBackgroundJob): Promise<boolean> {
  const params = job.params as unknown as JobParams;
  if (params.environment !== clickstreamEnvironment()) throw new Error('This deletion belongs to another environment and will not run here.');
  const key = params.types[params.type_index];
  if (!key) {
    await finishDeletion(job, params);
    return false;
  }
  const type = DATA_TYPE_BY_KEY.get(key) as ClickstreamDataType;
  const asOf = new Date(params.as_of);
  const match = matchFor(type, params.spec, asOf);
  if (!match) {
    // Not part of this deletion after all (an aggregate when one person was named): move on, delete nothing.
    await BackgroundJobModel.updateOne({ _id: job._id }, { $set: { cursor: null, 'params.type_index': params.type_index + 1 } });
    return true;
  }
  const idRange: Record<string, unknown> = { $lte: capOf(asOf) };
  if (job.cursor) idRange.$gt = job.cursor;
  const rows = await type.model.find({ ...match, _id: idRange }).sort({ _id: 1 }).limit(BATCH).select('_id file files bytes occurred_at').lean<{ _id: unknown; file?: string; files?: { name: string }[]; bytes?: number; occurred_at?: Date }[]>();
  const { done, failures, files } = type.files ? await removeFiles(type, rows) : { done: rows.map((row) => row._id), failures: [], files: 0 };
  if (done.length > 0) {
    if (type.unset) await type.model.updateMany({ _id: { $in: done } }, { $unset: Object.fromEntries(type.unset.map((field) => [field, ''])) });
    else await type.model.deleteMany({ _id: { $in: done } });
  }
  const dates = [...new Set([...params.dates, ...rows.flatMap((row) => (row.occurred_at ? [ymd(row.occurred_at)] : []))])].slice(0, MAX_DATES);
  const bytes = rows.filter((row) => done.includes(row._id)).reduce((sum, row) => sum + (row.bytes ?? 0), 0);
  const previous = params.report[key] ?? { rows: 0, files: 0, bytes: 0 };
  const more = rows.length === BATCH;
  await BackgroundJobModel.updateOne(
    { _id: job._id },
    {
      $inc: { succeeded: done.length, failed: failures.length },
      $set: {
        cursor: more ? rows.at(-1)?._id ?? job.cursor : null,
        'params.type_index': more ? params.type_index : params.type_index + 1,
        'params.dates': dates,
        [`params.report.${key}`]: { rows: previous.rows + done.length, files: previous.files + files, bytes: previous.bytes + bytes },
      },
      $push: { failures: { $each: failures, $slice: 20 } },
    }
  );
  return true;
}

async function finishDeletion(job: LeanBackgroundJob, params: JobParams): Promise<void> {
  const recent = params.dates.filter((date) => Date.now() - new Date(`${date}T00:00:00Z`).getTime() <= RAW_RECOMPUTE_DAYS * DAY_MS);
  for (const date of recent) {
    try {
      await aggregateHeatmapDay(date);
    } catch (error) {
      logs.server.error('clickstream', 'deleteRecompute', { error, date, msg: 'Heatmap rollup recompute after deletion failed' });
    }
  }
  await recordClickstreamAudit({
    category: 'DELETION',
    action: 'clickstreamDeleteCompleted',
    actor: job.actor?.id ? { id: job.actor.id, kind: 'HUMAN' } : SYSTEM_ACTOR,
    reason: params.reason,
    scope: { job_id: String(job._id), report: params.report, recomputed_days: recent, failed: job.failed },
  });
}

