import { GraphQLError } from 'graphql';
import { isObjectIdOrHexString } from 'mongoose';
import type { AuthUser } from '@context';
import { requestIdentity } from '@observability/requestIdentity';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { BackgroundJobModel, type BackgroundJobStatus } from '@modules/platform/backgroundJob/backgroundJob.model';
import { scheduleJob } from '@modules/platform/backgroundJob/backgroundJob.runner';
import { actorOf } from '@modules/platform/backgroundJob/backgroundJob.service';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { inSequence } from '@utils/in-sequence';
import { STRATEGIC_LIMITS, type StrategicType } from './strategic.constants';
import { badInput, checkedConfig, notFound, type StrategicConfig } from './strategic.config';
import { entityById } from './strategic.entities';
import { StrategicEntityModel, StrategicJobModel, type StrategicEntityDoc, type StrategicJobDoc } from './strategic.model';
import { finishResearch, progressOf } from './strategic.step';

/**
 * Starting, watching, stopping and repeating a research. The work itself runs
 * on the shared background runner (kind STRATEGIC_RESEARCH), so it goes on
 * after the browser closes and is picked up again after a restart.
 */

const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } });

export interface Starter {
  user: AuthUser;
  actor: QualityActor;
}

const ENDED: Readonly<Partial<Record<BackgroundJobStatus, 'COMPLETED' | 'FAILED' | 'CANCELLED'>>> = { CANCELLED: 'CANCELLED', FAILED: 'FAILED', COMPLETED: 'FAILED' };

/**
 * Close researches whose background job has ended without them: cancelled from
 * the jobs drawer, or its server died between the two writes. Left RUNNING,
 * one would block its anchor for ever.
 */
export async function settleJobs(filter: Record<string, unknown> = {}): Promise<number> {
  const running = await StrategicJobModel.find({ ...filter, status: 'RUNNING' }).lean<StrategicJobDoc[]>();
  if (running.length === 0) return 0;
  const jobs = await BackgroundJobModel.find({ _id: { $in: running.map((job) => job.background_job_id).filter(Boolean) } })
    .select('status error_message')
    .lean<Array<{ _id: unknown; status: BackgroundJobStatus; error_message: string }>>();
  const byId = new Map(jobs.map((job) => [String(job._id), job]));
  const settled = await inSequence(running, async (job) => {
    // Just created: its background job is the next write.
    if (!job.background_job_id && Date.now() - job.created_at.getTime() < 60_000) return false;
    const background = byId.get(job.background_job_id ?? '');
    const status = background ? ENDED[background.status] : 'FAILED';
    if (!status) return false;
    return await finishResearch(job, status, background?.error_message || (status === 'FAILED' ? 'The research stopped before it finished. Retry it to carry on.' : ''));
  });
  return settled.filter(Boolean).length;
}

/** Give a research document its background job and start it. */
async function launch(job: StrategicJobDoc, starter: Starter): Promise<StrategicJobDoc> {
  const owner = actorOf(starter.user);
  const background = await BackgroundJobModel.create({
    kind: 'STRATEGIC_RESEARCH',
    label: `Strategic research: ${job.anchor_name}`.slice(0, 200),
    url: `/external-lead-discovery?anchor=${job.anchor_id}`,
    params: { job_id: String(job._id) },
    total: 100,
    actor: owner,
    identity: requestIdentity.current() ?? { user: owner },
  });
  const saved = await StrategicJobModel.findOneAndUpdate({ _id: job._id }, { $set: { background_job_id: String(background._id) } }, { new: true }).lean<StrategicJobDoc>();
  await StrategicEntityModel.updateOne({ _id: job.anchor_id }, { $set: { research_status: 'RUNNING', last_job_id: String(job._id) } });
  scheduleJob(String(background._id));
  return saved as StrategicJobDoc;
}

async function assertRoom(user: AuthUser, wanted: number): Promise<void> {
  const running = await StrategicJobModel.countDocuments({ 'requested_by.id': user.id, status: 'RUNNING' });
  if (running + wanted > STRATEGIC_LIMITS.runningPerPerson) {
    throw conflict(`You have ${running} research${running === 1 ? '' : 'es'} running and at most ${STRATEGIC_LIMITS.runningPerPerson} can run at once. Wait for one to finish or cancel it.`);
  }
}

const runningFor = (anchorId: string) => StrategicJobModel.findOne({ anchor_id: anchorId, status: 'RUNNING' }).lean<StrategicJobDoc>();

async function startOne(anchor: StrategicEntityDoc, config: StrategicConfig, starter: Starter, scheduleId: string | null): Promise<StrategicJobDoc> {
  try {
    const created = await StrategicJobModel.create({
      anchor_id: String(anchor._id),
      anchor_type: anchor.entity_type,
      anchor_name: anchor.name,
      config,
      requested_by: starter.actor,
      schedule_id: scheduleId,
    });
    return await launch(created.toObject() as unknown as StrategicJobDoc, starter);
  } catch (error) {
    // Two starts at once: both people watch the one that won.
    const running = (error as { code?: number }).code === 11000 ? await runningFor(String(anchor._id)) : null;
    if (!running) throw error;
    return running;
  }
}

export function anchorIds(ids: readonly string[]): string[] {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw badInput('Pick at least one host, venue or community to research around.');
  if (unique.length > STRATEGIC_LIMITS.anchorsPerStart) throw badInput(`Research at most ${STRATEGIC_LIMITS.anchorsPerStart} at a time.`);
  if (!unique.every((id) => isObjectIdOrHexString(id))) throw badInput('One of the selected records could not be identified.');
  return unique;
}

export async function startResearch(anchors: readonly StrategicEntityDoc[], config: StrategicConfig, starter: Starter, scheduleId: string | null = null): Promise<StrategicJobDoc[]> {
  await settleJobs({ anchor_id: { $in: anchors.map((anchor) => String(anchor._id)) } });
  const running = await inSequence(anchors, (anchor) => runningFor(String(anchor._id)));
  const fresh = anchors.filter((_anchor, index) => !running[index]);
  await assertRoom(starter.user, fresh.length);
  const started = await inSequence(fresh, (anchor) => startOne(anchor, config, starter, scheduleId));
  return [...running.filter((job) => job !== null), ...started];
}

export async function jobById(id: string): Promise<StrategicJobDoc> {
  const job = isObjectIdOrHexString(id) ? await StrategicJobModel.findById(id).lean<StrategicJobDoc>() : null;
  if (!job) throw notFound('Research');
  return job;
}

/** Stop after the step in hand. What was found so far stays. */
export async function cancelResearch(job: StrategicJobDoc): Promise<StrategicJobDoc> {
  if (!(await finishResearch(job, 'CANCELLED'))) throw badInput('That research is no longer running.');
  await BackgroundJobModel.updateOne({ _id: job.background_job_id, status: 'RUNNING' }, { $set: { status: 'CANCELLED', finished_at: new Date(), lease_until: null } });
  return jobById(String(job._id));
}

/** Carry on a failed or cancelled research from the step it stopped at. */
export async function retryResearch(job: StrategicJobDoc, starter: Starter): Promise<StrategicJobDoc> {
  if (job.status === 'RUNNING') throw conflict('That research is still running.');
  if (job.status === 'COMPLETED') throw badInput('That research finished. Refresh it to look again.');
  await assertRoom(starter.user, 1);
  try {
    const again = await StrategicJobModel.findOneAndUpdate(
      { _id: job._id, status: job.status },
      { $set: { status: 'RUNNING', error_message: '', finished_at: null, background_job_id: null, requested_by: starter.actor }, $inc: { retries: 1 } },
      { new: true }
    ).lean<StrategicJobDoc>();
    if (!again) throw conflict('Someone else just acted on that research.');
    return await launch(again, starter);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) throw conflict('Another research around this record is already running.');
    throw error;
  }
}

/** Research again with the same request; `targetId` limits it to one result. */
export async function refreshResearch(anchorId: string, starter: Starter, targetId: string | null = null): Promise<StrategicJobDoc> {
  const anchor = await entityById(anchorId);
  const last = await StrategicJobModel.findOne({ anchor_id: anchorId, 'config.only_entity_id': null }).sort({ created_at: -1 }).lean<StrategicJobDoc>();
  const base = last ? (last.config as StrategicConfig) : checkedConfig({ targets: ['HOST', 'VENUE', 'COMMUNITY'] });
  if (targetId) {
    const target = await entityById(targetId);
    await StrategicEntityModel.updateOne({ _id: target._id }, { $set: { enriched_at: null } });
  }
  const [job] = await startResearch([anchor], { ...base, only_entity_id: targetId }, starter);
  return job;
}

/** Tokens and cost of every AI call made for a research, from the platform's own usage log. */
export async function aiSpend(jobIds: readonly string[]): Promise<Map<string, { tokens: number; cost_usd: number }>> {
  const rows = await OpenAiUsageLogModel.aggregate<{ _id: string; tokens: number; cost_usd: number }>([
    { $match: { detail: { $in: jobIds.map((id) => `strategic ${id}`) } } },
    { $group: { _id: '$detail', tokens: { $sum: '$total_tokens' }, cost_usd: { $sum: '$cost_usd' } } },
  ]);
  return new Map(rows.map((row) => [row._id.slice('strategic '.length), { tokens: row.tokens, cost_usd: row.cost_usd }]));
}

const iso = (value: Date | null | undefined) => value?.toISOString() ?? null;

/** Minutes left at the pace so far; null until there is a pace to go by. */
export function minutesLeft(job: Pick<StrategicJobDoc, 'status' | 'created_at'>, progress: number, now = Date.now()): number | null {
  if (job.status !== 'RUNNING' || progress < 5) return null;
  return Math.max(1, Math.round(((now - job.created_at.getTime()) * (100 - progress)) / progress / 60_000));
}

export function jobView(job: StrategicJobDoc, spend?: { tokens: number; cost_usd: number }) {
  const config = job.config as StrategicConfig;
  const progress = progressOf(job);
  return {
    id: String(job._id),
    anchor_id: job.anchor_id,
    anchor_type: job.anchor_type as StrategicType,
    anchor_name: job.anchor_name,
    status: job.status,
    phase: job.phase,
    progress,
    minutes_left: minutesLeft(job, progress),
    only_entity_id: config.only_entity_id ?? null,
    config: { ...config, category_ids: [...config.category_ids] },
    stats: job.stats,
    notes: job.notes.map((row) => ({ source: row.source, message: row.message, at: row.at.toISOString() })),
    error_message: job.error_message,
    retries: job.retries,
    requested_by: job.requested_by?.name ?? '',
    scheduled: Boolean(job.schedule_id),
    ai_tokens: spend?.tokens ?? 0,
    ai_cost_usd: spend?.cost_usd ?? 0,
    created_at: job.created_at.toISOString(),
    finished_at: iso(job.finished_at),
  };
}

export async function jobViews(jobs: readonly StrategicJobDoc[]) {
  const spend = await aiSpend(jobs.map((job) => String(job._id)));
  return jobs.map((job) => jobView(job, spend.get(String(job._id))));
}

export async function researchHistory(anchorId: string | null, limit: number): Promise<StrategicJobDoc[]> {
  await settleJobs(anchorId ? { anchor_id: anchorId } : {});
  return StrategicJobModel.find(anchorId ? { anchor_id: anchorId } : {}).sort({ created_at: -1 }).limit(Math.min(Math.max(limit, 1), 50)).lean<StrategicJobDoc[]>();
}
