/**
 * Analytics `SPEECH` against a real database: transcriptions by when they were
 * asked for, how they ended, the audio they covered (a cached answer read
 * none), how long they took and waited, and the transcripts AI read.
 */
import { Types } from 'mongoose';
import { AnalysisModel } from '@modules/ai/speech/analysis/analysis.model';
import {
  registerSpeechIntegration,
  type SpeechIntegration,
} from '@modules/ai/speech/integration/speech.integrations';
import { SpeechJobModel } from '@modules/ai/speech/job/transcriptionJob.model';
import { speechAnalytics } from '../../entity/speech.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const MINUTE = 60_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const integration: SpeechIntegration = {
  key: 'test_calls',
  portal: 'crm',
  label: 'Test calls',
  description: 'Calls',
  default_enabled: true,
  lane: 'BATCH',
  legacy_provider: null,
  ephemeral: false,
  read_roles: [],
};
registerSpeechIntegration(integration);

let keys = 0;
const job = (at: Date, over: object = {}) => {
  keys += 1;
  return {
    integration: 'test_calls',
    portal: 'crm',
    media: { kind: 'UPLOAD', value: 'SECRET FILE' },
    request_key: `key-${keys}`,
    lane: 'BATCH',
    status: 'COMPLETED',
    active: false,
    file_name: 'SECRET FILE',
    provider: 'LOCAL_WHISPER',
    detected_language: 'hi',
    duration_ms: 10 * MINUTE,
    processing_ms: 2 * MINUTE,
    queue_ms: 4000,
    from_cache: false,
    error_code: '',
    started_at: at,
    created_at: at,
    ...over,
  };
};

const analysis = (status: string, at: Date) => ({
  transcript_id: new Types.ObjectId(),
  job_id: new Types.ObjectId(),
  status,
  summary: 'SECRET SUMMARY',
  created_at: at,
});

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const breakdownOf = (page: EntityAnalyticsSections, key: string) =>
  page.breakdowns.find((item) => item.key === key)?.slices ?? [];
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(breakdownOf(page, key).map((slice) => [slice.key, slice.value]));
const series = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  page.trends
    .find((item) => item.key === trendKey)
    ?.series.find((item) => item.key === key)
    ?.values.reduce((sum, value) => sum + value, 0);

async function seed() {
  await SpeechJobModel.collection.insertMany([
    job(ago(1)),
    job(ago(2), { duration_ms: 30 * MINUTE, processing_ms: 10 * MINUTE, queue_ms: 8000, detected_language: 'en' }),
    // The same recording again: its words were already there.
    job(ago(3), { from_cache: true, queue_ms: 0, processing_ms: 500 }),
    // A voice message: nobody queues, and the engine said nothing of the language.
    job(ago(4), { integration: 'voice', portal: 'mweb', lane: 'INTERACTIVE', provider: 'OPENAI', detected_language: '', duration_ms: MINUTE, processing_ms: MINUTE, queue_ms: 0 }),
    job(ago(5), { status: 'FAILED', error_code: 'TIMED_OUT', provider: null, detected_language: '', duration_ms: 90 * MINUTE, queue_ms: 12_000 }),
    job(ago(6), { status: 'CANCELLED', provider: null, portal: '', started_at: null, queue_ms: 0 }),
    job(ago(0), { status: 'QUEUED', active: true, provider: null, started_at: null, queue_ms: 0, error_code: 'PROVIDER_UNAVAILABLE' }),
    job(ago(0), { status: 'TRANSCRIBING', active: true, provider: null, queue_ms: 0 }),
    // The previous period, and one before it.
    job(ago(40), { duration_ms: 5 * MINUTE, processing_ms: 5 * MINUTE, queue_ms: 2000 }),
    job(ago(41), { status: 'FAILED', error_code: 'INTERNAL', queue_ms: 2000 }),
    job(ago(70), { status: 'FAILED', error_code: 'QUEUE_FULL' }),
  ]);
  await AnalysisModel.collection.insertMany([
    analysis('READY', ago(1)),
    analysis('READY', ago(2)),
    analysis('FAILED', ago(3)),
    analysis('READY', ago(40)),
    analysis('READY', ago(75)),
  ]);
}

describe('speechAnalytics', () => {
  it('counts transcriptions and how they ended, with the previous period beside them', async () => {
    await seed();
    const page = await speechAnalytics(window);

    expect(kpi(page, 'spc_jobs')).toMatchObject({ value: 8, previous: 2 });
    expect(kpi(page, 'spc_completed')).toMatchObject({ value: 4, previous: 1 });
    expect(kpi(page, 'spc_failed')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
    // Of the ones that ended either way: one of five, and one of two.
    expect(kpi(page, 'spc_failure_rate')).toMatchObject({ value: 20, previous: 50, format: 'PERCENT' });
    expect(kpi(page, 'spc_cached')).toMatchObject({ value: 1, previous: 0 });
    expect(kpi(page, 'spc_active')).toMatchObject({ value: 2, previous: null });
    expect(series(page, 'spc_results', 'spc_completed')).toBe(4);
    expect(series(page, 'spc_results', 'spc_failed')).toBe(1);
    expect(series(page, 'spc_results', 'spc_cancelled')).toBe(1);
  });

  it('counts only the audio an engine listened to, and how long that took', async () => {
    await seed();
    const page = await speechAnalytics(window);

    expect(kpi(page, 'spc_minutes')).toMatchObject({ value: 41, previous: 5, format: 'DECIMAL' });
    expect(series(page, 'spc_minutes', 'spc_minutes')).toBe(41);
    // 13 minutes of work over the four completed, as the console averages it.
    expect(kpi(page, 'spc_processing_time')).toMatchObject({ value: 3.25 * MINUTE, previous: 5 * MINUTE, format: 'DURATION' });
    expect(kpi(page, 'spc_speed')).toMatchObject({ value: 31.7, previous: 100, higher_is_better: false });
  });

  it('averages the wait of the recordings that were queued and started', async () => {
    await seed();
    const page = await speechAnalytics(window);

    // 4 s, 8 s, 0 s, 12 s and the one running now; neither the voice message nor the ones that never started.
    expect(kpi(page, 'spc_wait')).toMatchObject({ value: 4800, previous: 2000, format: 'DURATION' });
  });

  it('counts the transcripts AI read and the ones it could not', async () => {
    await seed();
    const page = await speechAnalytics(window);

    expect(kpi(page, 'spc_analyses')).toMatchObject({ value: 2, previous: 1 });
    expect(kpi(page, 'spc_analyses_failed')).toMatchObject({ value: 1, previous: 0, higher_is_better: false });
    expect(series(page, 'spc_analyses', 'spc_analyses')).toBe(2);
    expect(series(page, 'spc_analyses', 'spc_analyses_failed')).toBe(1);
  });

  it('splits transcriptions by state, engine, language, console and failure', async () => {
    await seed();
    const page = await speechAnalytics(window);

    expect(slices(page, 'spc_by_status')).toEqual({
      QUEUED: 1,
      PREPROCESSING: 0,
      TRANSCRIBING: 1,
      DIARIZING: 0,
      ANALYZING: 0,
      COMPLETED: 4,
      FAILED: 1,
      CANCELLED: 1,
    });
    expect(slices(page, 'spc_by_provider')).toEqual({ LOCAL_WHISPER: 3, SARVAM: 0, OPENAI: 1, none: 4 });
    // Completed ones only, named by the console in the reader's language.
    expect(breakdownOf(page, 'spc_by_language')).toEqual([
      { key: 'hi', label: null, value: 2 },
      { key: 'en', label: null, value: 1 },
      { key: 'none', label: null, value: 1 },
    ]);
    expect(breakdownOf(page, 'spc_by_portal')).toEqual([
      { key: 'crm', label: 'CRM', value: 6 },
      { key: 'mweb', label: 'mWeb (Member App)', value: 1 },
      { key: 'none', label: null, value: 1 },
    ]);
    // A queued job keeps the error it will be tried again after; it has not failed.
    expect(slices(page, 'spc_errors')).toMatchObject({ TIMED_OUT: 1, PROVIDER_UNAVAILABLE: 0, INTERNAL: 0, QUEUE_FULL: 0 });
  });

  it('ranks features by transcriptions, then by key, naming the ones it knows', async () => {
    await seed();
    await SpeechJobModel.collection.insertMany([job(ago(1), { integration: 'another', duration_ms: 90_000, processing_ms: 30_000 })]);
    const page = await speechAnalytics(window);

    expect(page.leaderboard?.rows.map((row) => [row.name, ...row.values])).toEqual([
      ['Test calls', 7, 3, 1, 40, 4 * MINUTE],
      ['another', 1, 1, 0, 1.5, 30_000],
      ['voice', 1, 1, 0, 1, MINUTE],
    ]);
  });

  it('compares with the same dates a year earlier when asked to', async () => {
    await SpeechJobModel.collection.insertMany([job(ago(1)), job(ago(40)), job(ago(370)), job(ago(371))]);
    const page = await speechAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));

    expect(kpi(page, 'spc_jobs')).toMatchObject({ value: 1, previous: 2 });
  });

  it('links every widget to Speech Intelligence and carries no words', async () => {
    await seed();
    const page = await speechAnalytics(window);
    const widgets = [...page.kpis, ...page.trends, ...page.breakdowns, page.leaderboard];

    expect(page.link).toEqual({ surface: 'tech', path: '/speech' });
    expect(kpi(page, 'spc_jobs')?.link).toEqual({ surface: 'tech', path: '/speech/jobs' });
    expect(kpi(page, 'spc_wait')?.link).toEqual({ surface: 'tech', path: '/speech/monitoring' });
    expect(widgets.every((item) => item?.link)).toBe(true);
    expect(JSON.stringify(page)).not.toContain('SECRET');
  });

  it('reads zero everywhere on an empty database', async () => {
    const page = await speechAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(Array.from({ length: 12 }, () => 0));
    expect(page.trends.every((item) => item.series.every((line) => line.values.every((value) => value === 0)))).toBe(true);
    expect(page.breakdowns.every((item) => item.slices.every((slice) => slice.value === 0))).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
