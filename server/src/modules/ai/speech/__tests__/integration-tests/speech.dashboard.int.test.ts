/** Tech › Speech Intelligence › Overview: what was done, how long it took, and what it would have cost elsewhere. */
jest.mock('@modules/ai/openaiModels/openaiModels.service', () => ({ openAiModelService: { options: jest.fn() } }));

import { Types } from 'mongoose';
import { openAiModelService } from '@modules/ai/openaiModels/openaiModels.service';
import { registerSpeechIntegration } from '../../integration/speech.integrations';
import { SpeechJobModel, type LeanSpeechJob } from '../../job/transcriptionJob.model';
import { jobPub, jobsPub, paidRatePerMinute, speechUsage } from '../../speech.dashboard';

const options = openAiModelService.options as jest.Mock;
const NOW = new Date('2026-12-01T12:00:00Z').getTime();
const MINUTE = 60_000;

/** Straight into the collection, as a row an older release may have left: whatever `over` says, nothing filled in. */
const job = (over: Record<string, unknown> = {}) =>
  SpeechJobModel.collection.insertOne({
    request_key: new Types.ObjectId().toHexString(),
    integration: 'dash_call',
    portal: 'crm',
    provider: 'LOCAL_WHISPER',
    model: 'small',
    status: 'COMPLETED',
    active: false,
    from_cache: false,
    duration_ms: 0,
    processing_ms: 0,
    created_at: new Date(NOW - 60 * MINUTE),
    ...over,
  });

beforeAll(() => {
  registerSpeechIntegration({ key: 'dash_call', portal: 'crm', label: 'Dashboard calls', description: 'x', default_enabled: true, lane: 'BATCH', legacy_provider: null, ephemeral: false, read_roles: [] });
});
beforeEach(() => {
  jest.resetAllMocks();
  options.mockResolvedValue({ options: [], default_model: '' });
});

describe('the paid price of a minute', () => {
  const row = (id: string, per_minute: number | null) => ({ id, per_minute });

  it('is the default model’s', async () => {
    options.mockResolvedValue({ options: [row('a', 0.01), row('b', 0.006)], default_model: 'b' });
    expect(await paidRatePerMinute()).toEqual({ model: 'b', usd: 0.006 });
  });

  it('is the first priced model’s when the default has no price', async () => {
    options.mockResolvedValue({ options: [row('b', null), row('a', 0.01)], default_model: 'b' });
    expect(await paidRatePerMinute()).toEqual({ model: 'a', usd: 0.01 });
  });

  it('is not known when no model has one', async () => {
    options.mockResolvedValue({ options: [row('b', null)], default_model: 'b' });
    expect(await paidRatePerMinute()).toBeNull();
  });
});

describe('what the service did', () => {
  it('is nothing, without a division by nothing, before the first job', async () => {
    expect(await speechUsage(30, NOW)).toMatchObject({
      jobs: 0, completed: 0, failed: 0, from_cache: 0, audio_minutes: 0, average_processing_ms: 0, real_time_factor: null, paid_rate_usd: null, paid_rate_model: '', cost_avoided_usd: null, by_provider: [], by_day: [],
    });
  });

  it('counts the work done once, a cached answer not at all, and prices only what our own engine read', async () => {
    options.mockResolvedValue({ options: [{ id: 'paid', per_minute: 0.006 }], default_model: 'paid' });
    await job({ duration_ms: 100 * MINUTE, processing_ms: 20 * MINUTE });
    await job({ duration_ms: 100 * MINUTE, processing_ms: 20 * MINUTE, from_cache: true });
    await job({ provider: 'SARVAM', model: 'saaras', duration_ms: 50 * MINUTE, processing_ms: 10 * MINUTE });
    await job({ status: 'FAILED', duration_ms: 9 * MINUTE });
    await job({ status: 'QUEUED', active: true });
    await job({ status: 'TRANSCRIBING', active: true });
    const usage = await speechUsage(30, NOW);
    expect(usage).toMatchObject({ jobs: 6, completed: 3, failed: 1, from_cache: 1, queued: 1, running: 1, audio_minutes: 150, average_processing_ms: 10 * MINUTE, real_time_factor: 0.2 });
    expect(usage).toMatchObject({ paid_rate_model: 'paid', paid_rate_usd: 0.006, cost_avoided_usd: 0.6 });
    expect(usage.by_provider.find(({ key }) => key === 'SARVAM')).toMatchObject({ total: 1, audio_minutes: 50, average_processing_ms: 10 * MINUTE });
    expect(usage.by_integration).toEqual([expect.objectContaining({ key: 'dash_call', label: 'Dashboard calls' })]);
    expect(usage.by_day).toEqual([expect.objectContaining({ key: '2026-12-01', total: 6 })]);
  });

  it('has no speed to give for jobs that only failed', async () => {
    await job({ status: 'FAILED' });
    expect(await speechUsage(30, NOW)).toMatchObject({ jobs: 1, average_processing_ms: 0, real_time_factor: null, by_portal: [{ key: 'crm', average_processing_ms: 0 }] });
  });

  it('names a kind that is no longer registered by its key, and a row with none by nothing', async () => {
    await job({ integration: 'retired_kind' });
    await job({ integration: null, provider: null });
    const usage = await speechUsage(30, NOW);
    expect(usage.by_integration.map(({ key, label }) => [key, label]).sort()).toEqual([['', ''], ['retired_kind', 'retired_kind']]);
    expect(usage.by_provider.map(({ key }) => key).sort()).toEqual(['', 'LOCAL_WHISPER']);
  });

  it.each([
    [0, 1],
    [7.9, 7],
    [9999, 365],
  ])('over %s days is over %s', async (asked, used) => {
    await job({ created_at: new Date(NOW - (used - 0.5) * 24 * 60 * MINUTE) });
    await job({ created_at: new Date(NOW - (used + 0.5) * 24 * 60 * MINUTE) });
    expect(await speechUsage(asked, NOW)).toMatchObject({ days: used, jobs: 1 });
  });
});

describe('one job', () => {
  const at = new Date('2026-12-01T10:00:00Z');
  const lean = (over: Record<string, unknown> = {}) =>
    ({ _id: new Types.ObjectId(), integration: 'dash_call', requested_by: '', options: { task: 'TRANSCRIBE', language: 'auto' }, transcript_id: null, analysis_id: null, created_at: at, started_at: null, completed_at: null, ...over }) as unknown as LeanSpeechJob;

  it('shows what happened to it and never its words', () => {
    const transcript = new Types.ObjectId();
    const shown = jobPub(lean({ transcript_id: transcript, analysis_id: new Types.ObjectId(), started_at: at, completed_at: at, text: 'private words' }), 'Asha');
    expect(shown).toMatchObject({ integration_label: 'Dashboard calls', requested_by_name: 'Asha', transcript_id: String(transcript), analyzed: true, started_at: at.toISOString(), completed_at: at.toISOString() });
    expect(JSON.stringify(shown)).not.toContain('private words');
  });

  it('that has not started, of a kind no longer registered, says so', () => {
    expect(jobPub(lean({ integration: 'retired_kind' }))).toMatchObject({ integration_label: 'retired_kind', transcript_id: null, analyzed: false, started_at: null, completed_at: null, requested_by_name: '' });
  });

  it('asked for by nobody in particular has no name beside it', async () => {
    const asked = await jobsPub([lean(), lean({ requested_by: new Types.ObjectId().toHexString() })]);
    expect(asked[0].requested_by_name).toBe('');
    expect(asked[1].requested_by).not.toBe('');
  });
});
