import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { requestIdentity } from '@observability/requestIdentity';
import { validate } from '@utils/validate';
import { BackgroundJobModel, type LeanBackgroundJob } from '@modules/platform/backgroundJob/backgroundJob.model';
import { scheduleJob } from '@modules/platform/backgroundJob/backgroundJob.runner';
import type { ClickstreamActor } from '../access/clickstreamAccess';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { clickstreamEnvironment } from '../clickstream.features';
import { avgDocBytes } from '../storage/clickstreamStorage';
import { DATA_TYPE_BY_KEY, type ClickstreamDataType } from './clickstreamDataTypes';
import { capOf, type DeletionJobParams } from './clickstreamDeletion.step';
import { DeletionPreviewModel, type DeletionCount } from './clickstreamDeletion.model';
import { deletionSpecSchema, describeScope, matchFor, type DeletionSpec } from './clickstreamDeletion.scope';

/**
 * Bulk deletion of analytics data (spec §14): a dry run counts what a spec
 * covers; an explicit confirmation of that preview starts a background job
 * (the existing job runner: leased, resumable after a restart, cancellable
 * between batches, its progress in every console's header). Each batch removes
 * files before their rows, so a failed file keeps its row for the next try.
 * When it ends, heatmap rollups of the days it touched are recomputed and the
 * report is written to the deletion audit log.
 */

const failed = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

async function countType(type: ClickstreamDataType, spec: DeletionSpec, asOf: Date): Promise<DeletionCount | null> {
  const match = matchFor(type, spec, asOf);
  if (!match) return null;
  const scoped = { ...match, _id: { $lte: capOf(asOf) } };
  if (type.files) {
    const [row] = await type.model.aggregate<{ rows: number; bytes: number; files: number }>([
      { $match: scoped },
      { $group: { _id: null, rows: { $sum: 1 }, bytes: { $sum: '$bytes' }, files: { $sum: type.files === 'RECORDING' ? { $size: '$files' } : 1 } } },
    ]);
    return { data_type: type.key, rows: row?.rows ?? 0, bytes: row?.bytes ?? 0, files: row?.files ?? 0, action: 'DELETE' };
  }
  const rows = await type.model.countDocuments(scoped);
  return { data_type: type.key, rows, bytes: rows * (await avgDocBytes(type.model)), files: 0, action: type.unset ? 'UNSET' : 'DELETE' };
}

export async function previewDeletion(raw: unknown, actor: ClickstreamActor) {
  const spec = await validate(deletionSpecSchema, raw);
  const asOf = new Date();
  const counts = (await Promise.all(spec.data_types.map((key) => countType(DATA_TYPE_BY_KEY.get(key) as ClickstreamDataType, spec, asOf)))).filter(
    (count): count is DeletionCount => count !== null
  );
  const scopeText = describeScope(spec, asOf);
  const preview = await DeletionPreviewModel.create({ environment: clickstreamEnvironment(), spec, scope_text: scopeText, counts, as_of: asOf, actor_id: actor.id });
  await recordClickstreamAudit({ category: 'DELETION', action: 'previewClickstreamDelete', actor, scope: { preview_id: String(preview._id), scope: scopeText } });
  return {
    preview_id: String(preview._id),
    environment: preview.environment,
    scope: scopeText,
    timezone: spec.timezone,
    as_of: asOf.toISOString(),
    expires_at: new Date(asOf.getTime() + 30 * 60_000).toISOString(),
    counts,
    total_rows: counts.reduce((sum, count) => sum + count.rows, 0),
    total_files: counts.reduce((sum, count) => sum + count.files, 0),
    recoverable_bytes: counts.reduce((sum, count) => sum + (count.action === 'DELETE' ? count.bytes : 0), 0),
    skipped: spec.data_types.filter((key) => !counts.some((count) => count.data_type === key)),
    note: 'Analytics only: no account, payment, booking, lead or other business record can be deleted here.',
  };
}

export async function executeDeletion(input: { preview_id: string; confirm: boolean; reason: string }, actor: ClickstreamActor, user: AuthUser) {
  if (!input.confirm) throw failed('Confirm the deletion to run it.');
  if (!input.reason?.trim() || input.reason.trim().length < 3) throw failed('Say why (at least 3 characters).');
  const preview = Types.ObjectId.isValid(input.preview_id) ? await DeletionPreviewModel.findById(input.preview_id) : null;
  if (!preview) throw failed('That preview has expired or does not exist. Run the dry run again.', 'NOT_FOUND');
  if (preview.environment !== clickstreamEnvironment()) throw failed('That preview belongs to another environment.', 'FORBIDDEN');
  if (preview.executed_job_id) return { job_id: preview.executed_job_id, already_started: true };
  const total = preview.counts.reduce((sum, count) => sum + count.rows, 0);
  const params: DeletionJobParams = {
    preview_id: String(preview._id),
    environment: preview.environment,
    spec: preview.spec as unknown as DeletionSpec,
    as_of: preview.as_of.toISOString(),
    types: preview.counts.filter((count) => count.rows > 0).map((count) => count.data_type),
    type_index: 0,
    dates: [],
    report: {},
    reason: input.reason.trim(),
  };
  const actorOfUser = { id: user.id, email: user.email ?? '', roles: [...user.roles] };
  const job = await BackgroundJobModel.create({
    kind: 'CLICKSTREAM_DELETE',
    label: 'Clickstream data deletion',
    url: '/clickstream/data?selectedtab=bulk-delete',
    params,
    total,
    actor: actorOfUser,
    identity: requestIdentity.current() ?? { user: actorOfUser },
  });
  // A second click on the same preview answers with this job instead of starting another.
  const claimed = await DeletionPreviewModel.updateOne({ _id: preview._id, executed_job_id: '' }, { $set: { executed_job_id: String(job._id) } });
  if (claimed.modifiedCount === 0) {
    await BackgroundJobModel.deleteOne({ _id: job._id });
    const again = await DeletionPreviewModel.findById(preview._id).lean();
    return { job_id: again?.executed_job_id ?? '', already_started: true };
  }
  await recordClickstreamAudit({ category: 'DELETION', action: 'bulkClickstreamDelete', actor, reason: params.reason, scope: { job_id: String(job._id), scope: preview.scope_text, counts: preview.counts } });
  scheduleJob(String(job._id));
  return { job_id: String(job._id), already_started: false };
}

export async function deletionStatus(jobId: string) {
  const job = Types.ObjectId.isValid(jobId) ? await BackgroundJobModel.findOne({ _id: jobId, kind: 'CLICKSTREAM_DELETE' }).lean<LeanBackgroundJob>() : null;
  if (!job) throw failed('That deletion job does not exist (finished jobs are kept a week).', 'NOT_FOUND');
  const params = job.params as unknown as DeletionJobParams;
  return {
    job_id: String(job._id),
    status: job.status,
    total: job.total,
    processed: job.succeeded,
    failed: job.failed,
    failures: job.failures.map((failure) => `${failure.id}: ${failure.message}`),
    current_type: params.types[params.type_index] ?? null,
    report: Object.entries(params.report ?? {}).map(([data_type, row]) => ({ data_type, ...row })),
    error: job.error_message,
    started_at: job.created_at.toISOString(),
    finished_at: job.finished_at?.toISOString() ?? null,
  };
}
