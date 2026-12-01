import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import { openAiModelService } from '@modules/ai/openaiModels/openaiModels.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { speechIntegration } from './integration/speech.integrations';
import { SpeechJobModel, type LeanSpeechJob } from './job/transcriptionJob.model';
import { SPEECH_LIMITS } from './speech.constants';

/** What the service did, for how long, for whom, and what it would have cost elsewhere. */

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_DAYS = 365;

const since = (days: number, now: number) => new Date(now - Math.min(MAX_DAYS, Math.max(1, Math.trunc(days))) * DAY_MS);

const minutes = (ms: number): number => Math.round((ms / 60_000) * 10) / 10;

/** USD a minute of audio costs on the default paid transcription model; null when no price is known. */
export async function paidRatePerMinute(): Promise<{ model: string; usd: number } | null> {
  const { options, default_model } = await openAiModelService.options('TRANSCRIPTION');
  const priced = options.filter((row) => typeof row.per_minute === 'number');
  const chosen = priced.find((row) => row.id === default_model) ?? priced.at(0);
  return chosen && typeof chosen.per_minute === 'number' ? { model: chosen.id, usd: chosen.per_minute } : null;
}

interface Group {
  _id: string | null;
  total: number;
  completed: number;
  failed: number;
  duration_ms: number;
  processing_ms: number;
}

const GROUP_FIELDS = {
  total: { $sum: 1 },
  completed: { $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] } },
  failed: { $sum: { $cond: [{ $eq: ['$status', 'FAILED'] }, 1, 0] } },
  // A cached answer read no audio, so its minutes are not work done.
  duration_ms: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'COMPLETED'] }, { $ne: ['$from_cache', true] }] }, '$duration_ms', 0] } },
  processing_ms: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'COMPLETED'] }, { $ne: ['$from_cache', true] }] }, '$processing_ms', 0] } },
};

const grouped = (match: Record<string, unknown>, by: string | Record<string, unknown>) =>
  SpeechJobModel.aggregate<Group>([{ $match: match }, { $group: { _id: by, ...GROUP_FIELDS } }, { $sort: { total: -1 } }]);

const groupPub = (row: Group) => ({
  key: row._id ?? '',
  total: row.total,
  completed: row.completed,
  failed: row.failed,
  audio_minutes: minutes(row.duration_ms),
  average_processing_ms: row.completed > 0 ? Math.round(row.processing_ms / row.completed) : 0,
});

export async function speechUsage(days: number, now = Date.now()) {
  const match = { created_at: { $gte: since(days, now) } };
  const [all, byIntegration, byProvider, byModel, byPortal, byDay, cached, queued, running, rate] = await Promise.all([
    grouped(match, { $literal: 'all' }),
    grouped(match, '$integration'),
    grouped(match, '$provider'),
    grouped(match, '$model'),
    grouped(match, '$portal'),
    SpeechJobModel.aggregate<Group>([{ $match: match }, { $group: { _id: { $dateToString: { date: '$created_at', format: '%Y-%m-%d' } }, ...GROUP_FIELDS } }, { $sort: { _id: 1 } }]),
    SpeechJobModel.countDocuments({ ...match, from_cache: true }),
    SpeechJobModel.countDocuments({ status: 'QUEUED' }),
    SpeechJobModel.countDocuments({ active: true, status: { $ne: 'QUEUED' } }),
    paidRatePerMinute(),
  ]);
  const total = all.at(0);
  const localMinutes = minutes(byProvider.find((row) => row._id === 'LOCAL_WHISPER')?.duration_ms ?? 0);
  return {
    days: Math.min(MAX_DAYS, Math.max(1, Math.trunc(days))),
    jobs: total?.total ?? 0,
    completed: total?.completed ?? 0,
    failed: total?.failed ?? 0,
    from_cache: cached,
    queued,
    running,
    audio_minutes: minutes(total?.duration_ms ?? 0),
    average_processing_ms: total && total.completed > 0 ? Math.round(total.processing_ms / total.completed) : 0,
    real_time_factor: total && total.duration_ms > 0 ? Math.round((total.processing_ms / total.duration_ms) * 1000) / 1000 : null,
    paid_rate_usd: rate?.usd ?? null,
    paid_rate_model: rate?.model ?? '',
    cost_avoided_usd: rate ? Math.round(localMinutes * rate.usd * 100) / 100 : null,
    by_integration: byIntegration.map((row) => ({ ...groupPub(row), label: speechIntegration(row._id ?? '')?.label ?? row._id ?? '' })),
    by_provider: byProvider.map(groupPub),
    by_model: byModel.map(groupPub),
    by_portal: byPortal.map(groupPub),
    by_day: byDay.map(groupPub),
  };
}

const JOB_TABLE: TableEntityConfig = {
  searchFields: ['file_name', 'source_id', 'integration', 'error_message'],
  sortFields: {
    created_at: 'created_at',
    completed_at: 'completed_at',
    status: 'status',
    integration: 'integration',
    portal: 'portal',
    duration_ms: 'duration_ms',
    processing_ms: 'processing_ms',
    provider: 'provider',
    model: 'model',
    attempts: 'attempts',
    priority: 'priority',
  },
  filterFields: {
    status: { type: 'enum' },
    integration: { type: 'enum' },
    portal: { type: 'enum' },
    provider: { type: 'enum' },
    model: { type: 'enum' },
    detected_language: { type: 'string' },
    created_at: { type: 'date' },
    from_cache: { type: 'boolean' },
    requested_by: { type: 'string' },
  },
  defaultSort: { created_at: -1 },
};

const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

/** A job without its words: what any administrator of the service may see. */
export function jobPub(job: LeanSpeechJob, requestedByName = '') {
  return {
    id: String(job._id),
    integration: job.integration,
    integration_label: speechIntegration(job.integration)?.label ?? job.integration,
    portal: job.portal,
    source_id: job.source_id,
    file_name: job.file_name,
    size_bytes: job.size_bytes,
    requested_by: job.requested_by,
    requested_by_name: requestedByName,
    status: job.status,
    progress: job.progress,
    lane: job.lane,
    task: job.options.task,
    language: job.options.language,
    detected_language: job.detected_language,
    provider: job.provider,
    model: job.model,
    duration_ms: job.duration_ms,
    processing_ms: job.processing_ms,
    queue_ms: job.queue_ms,
    attempts: job.attempts,
    from_cache: job.from_cache,
    diarization: job.diarization,
    cancel_requested: job.cancel_requested,
    transcript_id: job.transcript_id ? String(job.transcript_id) : null,
    analyzed: job.analysis_id !== null,
    error_code: job.error_code,
    error_message: job.error_message,
    created_at: iso(job.created_at),
    started_at: iso(job.started_at),
    completed_at: iso(job.completed_at),
  };
}

export async function jobsPub(jobs: readonly LeanSpeechJob[]) {
  const people = await userDisplayMap(jobs.map((job) => job.requested_by).filter(Boolean));
  return jobs.map((job) => jobPub(job, job.requested_by ? displayFrom(people, job.requested_by).name : ''));
}

export async function speechJobsTable(query: TableQueryInput | null | undefined, base: Record<string, unknown> = {}) {
  const { docs, total, page, page_size } = await runTableQuery<{ toObject(): unknown }>(SpeechJobModel, base, query, JOB_TABLE);
  return { rows: await jobsPub(docs.map((doc) => doc.toObject() as LeanSpeechJob)), total, page, page_size };
}

export const BATCH_LIMIT = SPEECH_LIMITS.maxBatch;
