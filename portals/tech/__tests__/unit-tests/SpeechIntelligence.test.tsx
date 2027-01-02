/**
 * Tech › Speech Intelligence. What has to hold: a service that is off or down is
 * said in words, nothing destructive happens without a yes, a recording goes up
 * privately before it is transcribed, a transcript plays, searches and saves on
 * the revision it was read at, and what could not be scored says so.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { DuncitColumn } from '@duncit/table';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';

const h = vi.hoisted(() => ({ query: vi.fn(), upload: vi.fn(), refreshed: vi.fn(), stop: vi.fn() }));
vi.mock('@apollo/client/react', async (io) => {
  const { apolloOpsFactory } = await import('../mocks/ops');
  const made = await apolloOpsFactory(io as never);
  return { ...made, useQuery: (doc: never) => ({ stopPolling: h.stop, ...made.useQuery(doc) }), useApolloClient: () => ({ query: h.query }) };
});
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/media-picker', async (io) => ({ ...(await io<typeof import('@duncit/media-picker')>()), uploadFileWithTicket: h.upload }));
vi.mock('@duncit/table', async (io) => ({
  ...(await io<typeof import('@duncit/table')>()),
  useApolloTableFetch: (_c: unknown, _q: unknown, _k: string, options: { extraFilters?: unknown }) => options.extraFilters,
  DuncitTable: ({ columns, refetchRef, fetchRows, getRowId }: { columns: DuncitColumn<Record<string, unknown>>[]; refetchRef: { current: (() => void) | null }; fetchRows: unknown; getRowId: (row: never) => string }) => {
    refetchRef.current = h.refreshed;
    return (
      <div data-testid="table" data-filters={JSON.stringify(fetchRows)}>
        {(ops.tableRows as Record<string, unknown>[]).map((row) => (
          <div key={getRowId(row as never)} data-testid={`row-${getRowId(row as never)}`}>
            {columns.map((column) => (
              <div key={column.field} data-col={column.field}>
                {column.cellRenderer ? column.cellRenderer(row) : String(column.valueGetter?.(row) ?? '')}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  },
}));

import OverviewPage from '../../src/pages/speech/OverviewPage';
import MonitoringPage from '../../src/pages/speech/MonitoringPage';
import ModelsPage from '../../src/pages/speech/ModelsPage';
import JobsPage from '../../src/pages/speech/JobsPage';
import IntegrationsPage from '../../src/pages/speech/IntegrationsPage';
import SettingsPage from '../../src/pages/speech/speech-settings';
import { makeSpeechSettingsSchema } from '../../src/pages/speech/speech-settings/speech-settings.types';
import StudioPage from '../../src/pages/speech/studio';
import { healthText, playTime, providerLabel, statusLabel } from '../../src/pages/speech/shared';

const t = (key: string) => key;
const text = t as never;
const health = { problem: '', message: '', enabled: true, version: '1.0.0', not_ready_reason: '', active_model: 'turbo', loaded_model: null, diarization: '', queue_length: 0, running: 0, deferred: '', uptime_seconds: 7300, using_bootstrap_key: false, device: 'cpu', compute_type: 'int8' };
const usage = { days: 30, jobs: 5, completed: 4, failed: 1, from_cache: 2, queued: 3, running: 1, audio_minutes: 12.5, average_processing_ms: 4200, real_time_factor: 0.3, paid_rate_usd: 0.006, paid_rate_model: 'whisper-1', cost_avoided_usd: 0.07, by_integration: [{ key: 'crm_device_call', label: 'CRM app calls', total: 5, failed: 1, audio_minutes: 12.5 }], by_provider: [{ key: 'LOCAL_WHISPER', total: 5, failed: 1, audio_minutes: 12.5 }, { key: '', total: 1, failed: 1, audio_minutes: 0 }] };
const metrics = { cpu_percent: 42.4, cpu_count: 8, memory_percent: 50, memory_available_mb: 18000, process_memory_mb: 900, disk_free_mb: 1000, disk_percent: 16, gpus: [{ name: 'T4', utilization: 10, memory_used_mb: 1, memory_total_mb: 2 }], completed: 3, failed: 1, real_time_factor: null, average_queue_ms: 2500, deferred: 'CPU', uptime_seconds: 1, events: [{ at: '2026-12-01T10:00:00.000Z', reason: 'CPU' }, { at: '2026-12-01T11:00:00.000Z', reason: 'MEMORY' }] };
const model = (over = {}) => ({ name: 'small', installed: true, downloading: false, disk_mb: 480, download_mb: 486, ram_mb: 1100, gpu_mb: 1300, can_translate: true, active: false, loaded: false, error: '', ...over });
const job = (over = {}) => ({ id: 'j1', integration: 'speech_studio', integration_label: 'Transcription Studio', portal: 'tech', source_id: 'f1', file_name: 'call.m4a', requested_by_name: 'Asha', status: 'COMPLETED', progress: 100, task: 'TRANSCRIBE', language: 'auto', detected_language: 'hi', provider: 'LOCAL_WHISPER', model: 'turbo', duration_ms: 65_000, attempts: 1, from_cache: true, transcript_id: 't1', error_code: '', error_message: '', created_at: '2026-12-01T10:00:00.000Z', completed_at: null, ...over });
const integration = (over = {}) => ({ key: 'crm_device_call', portal: 'crm', label: 'CRM app calls', description: 'x', enabled: true, provider: 'AUTO', allow_external: false, analyze: false, legacy_provider: 'SARVAM', ephemeral: false, read_roles: ['CRM_MANAGER'], ...over });
const settings = (over = {}) => ({
  revision: 4, provider_priority: ['LOCAL_WHISPER', 'SARVAM', 'OPENAI'], vocabulary: 'Duncit', candidate_languages: ['hi', 'en'], transcript_retention_days: 365, job_retention_days: 365, redact_sensitive: false,
  engine: { beam_size: 5, chunk_minutes: 5, denoise: false, cpu_pause_percent: 85, memory_pause_percent: 90, idle_unload_minutes: 30 },
  criteria: [{ key: 'clarity', label: 'Clarity', guidance: 'g', weight: 60, needs_speakers: false }, { key: 'closing', label: 'Closing', guidance: 'g2', weight: 40, needs_speakers: false }],
  integrations: [integration(), integration({ key: 'ask', label: 'Voice', legacy_provider: null, ephemeral: true, read_roles: [] })],
  external_fallback_enabled: false, fallback_provider: null, max_file_mb: 100, max_duration_minutes: 120, max_queue: 50, max_retries: 3, ...over,
});
const line = (start_ms: number, words: string, speaker: string | null = null) => ({ start_ms, end_ms: start_ms + 1000, text: words, speaker });
const transcript = (over = {}) => ({ id: 't1', provider: 'LOCAL_WHISPER', model: 'turbo', language: 'hi', timed: true, diarization: '', redacted: false, edited: false, edited_by_name: '', revision: 2, text: 'x', segments: [line(0, 'Namaste ji', 'SPEAKER_1'), line(61_000, 'Booking confirm')], speaker_names: [{ speaker: 'SPEAKER_1', name: 'Asha' }], ...over });
const analysis = (over = {}) => ({
  transcript_id: 't1', status: 'READY', error: '', model: 'm', outdated: true, summary: 'A booking.', key_points: ['Booked'], unresolved_questions: ['Price?'], objections: ['Costly'], requirements: ['Hall'], outcome: 'Interested', commitments: ['Call back'], next_communication: 'Send price', score: 72, coverage: 60,
  questions: [{ question: 'When?', answer: '5 pm', at_ms: 61_000 }], action_items: [{ text: 'Confirm', owner: 'Asha', due: '', at_ms: null }],
  suggestions: [{ at_ms: 0, original: 'Namaste ji', issue: 'Rushed', explanation: 'Too fast', improved: 'Namaste, kaise hain?', severity: 'LOW', confidence: 70 }],
  criteria: [{ key: 'clarity', label: 'Clarity', weight: 60, score: 72, reason: 'Short', unavailable: '', override: null }, { key: 'listening', label: 'Listening', weight: 40, score: null, reason: '', unavailable: 'NEEDS_SPEAKERS', override: null }, { key: 'x', label: 'Other', weight: 0, score: null, reason: '', unavailable: 'NO_EVIDENCE', override: null }],
  metrics: { speech_ms: 2000, silence_ms: 59_000, words_per_minute: null, interruptions: null, long_pauses: [{ at_ms: 1, ms: 5000 }], filler_words: [{ text: 'matlab', count: 2 }], repeated_phrases: [] },
  ...over,
});
const result = (over = {}) => ({ getTranscript: { media_url: 'https://x/rec', job: job(), transcript: transcript(), analysis: analysis(), ...over } });
const refetch = vi.fn().mockResolvedValue({});
const seed = (name: string, data: unknown) => {
  ops.q[name] = { data, refetch };
};

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  ops.confirm.mockResolvedValue(true);
});

describe('every page', () => {
  const pages = [
    ['monitoring', MonitoringPage, 'WhisperMetrics'],
    ['models', ModelsPage, 'WhisperModels'],
    ['integrations', IntegrationsPage, 'SpeechSettings'],
    ['settings', SettingsPage, 'SpeechSettings'],
    ['studio', StudioPage, 'SpeechAvailability'],
  ] as const;
  it.each(pages)('%s waits, and says why it could not load', (_name, Page, query) => {
    ops.q[query] = { loading: true };
    const { unmount } = renderWithProviders(<Page />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q[query] = { error: new Error('no access') };
    renderWithProviders(<Page />);
    expect(screen.getByText(/no access/)).toBeInTheDocument();
  });

  it('a transcript waits and fails the same way', () => {
    ops.q.GetTranscript = { loading: true };
    const { unmount } = renderWithProviders(<StudioPage />, { initialEntries: ['/?job=j1'] });
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.GetTranscript = { error: new Error('gone') };
    renderWithProviders(<StudioPage />, { initialEntries: ['/?job=j1'] });
    expect(screen.getByText(/gone/)).toBeInTheDocument();
  });

  it('a test of the connection that answers nothing says nothing', async () => {
    seed('WhisperHealth', { whisperHealth: health });
    seed('WhisperMetrics', { whisperMetrics: metrics });
    renderWithProviders(<MonitoringPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
    await waitFor(() => expect(mutation('WhisperTestConnection')).toHaveBeenCalled());
    expect(ops.notifyError).not.toHaveBeenCalled();
  });

  it('a benchmark and an export that answer nothing say nothing', async () => {
    seed('WhisperModels', { whisperModels: [model()] });
    h.query.mockResolvedValueOnce({ data: { listTranscriptionJobs: { rows: [job()] } } });
    const { unmount } = renderWithProviders(<ModelsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Benchmark' }));
    await waitFor(() => expect(mutation('BenchmarkWhisperModel')).toHaveBeenCalled());
    unmount();
    seed('GetTranscript', result({ media_url: null }));
    h.query.mockResolvedValueOnce({});
    renderWithProviders(<StudioPage />, { initialEntries: ['/?job=j1'] });
    fireEvent.click(screen.getByRole('button', { name: 'Play from 0:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'JSON' }));
    await waitFor(() => expect(h.query).toHaveBeenCalledTimes(2));
    expect(ops.notifyError).not.toHaveBeenCalled();
  });

  it('a delete that fails leaves the transcript on screen', async () => {
    seed('GetTranscript', result());
    mutation('DeleteTranscript').mockRejectedValueOnce(new Error('not yours'));
    renderWithProviders(<StudioPage />, { initialEntries: ['/?job=j1'] });
    fireEvent.click(screen.getByRole('button', { name: 'Delete transcript' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalled());
    expect(screen.getByText('Conversation analysis')).toBeInTheDocument();
  });

  it('taking the chosen file back, or emptying a weight, is told', async () => {
    seed('SpeechAvailability', { speechAvailability: { available: true, max_file_mb: 1, max_duration_minutes: 1 } });
    const { unmount } = renderWithProviders(<StudioPage />);
    fireEvent.change(screen.getByLabelText('Choose a recording', { selector: 'input' }), { target: { files: [] } });
    expect(await screen.findByText('Choose a recording', { selector: 'p' })).toBeInTheDocument();
    unmount();
    seed('SpeechSettings', { speechSettings: settings() });
    renderWithProviders(<SettingsPage />);
    fireEvent.change(screen.getByLabelText(/Weight of Clarity/), { target: { value: '' } });
    expect(await screen.findByText(/Weights add up to 40%/)).toBeInTheDocument();
  });
});

describe('the overview', () => {
  it('shows what was done, for whom and what it saved', () => {
    seed('WhisperHealth', { whisperHealth: { ...health, using_bootstrap_key: true } });
    seed('SpeechUsage', { speechUsage: usage });
    renderWithProviders(<OverviewPage />);
    for (const shown of ['turbo', '12.5 min', '$0.07', '0.3x the recording’s length', 'CRM app calls', 'At $0.006 a minute on whisper-1']) expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.getByText(/still the one made by the deploy/)).toBeInTheDocument();
  });

  it('says when the service is off or down, and when a price is unknown', () => {
    seed('WhisperHealth', { whisperHealth: { ...health, problem: 'DISABLED', active_model: '' } });
    seed('SpeechUsage', { speechUsage: { ...usage, paid_rate_usd: null, cost_avoided_usd: null, real_time_factor: null, by_integration: [], by_provider: [] } });
    const { unmount } = renderWithProviders(<OverviewPage />);
    expect(screen.getByText(/Switched off/)).toBeInTheDocument();
    expect(screen.getByText('No price is known for a paid model')).toBeInTheDocument();
    expect(screen.getAllByText('Nothing was transcribed in this period.')).toHaveLength(2);
    unmount();
    seed('WhisperHealth', { whisperHealth: { ...health, problem: 'UNREACHABLE', message: 'refused' } });
    renderWithProviders(<OverviewPage />);
    expect(screen.getByText(/could not be reached. refused/)).toBeInTheDocument();
  });

  it('waits, and shows why it could not load', () => {
    const { unmount } = renderWithProviders(<OverviewPage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.WhisperHealth = { error: new Error('no access') };
    renderWithProviders(<OverviewPage />);
    expect(screen.getByText(/no access/)).toBeInTheDocument();
  });
});

it('names every state, problem and provider', () => {
  for (const status of ['QUEUED', 'PREPROCESSING', 'TRANSCRIBING', 'DIARIZING', 'ANALYZING', 'COMPLETED', 'FAILED', 'CANCELLED']) expect(statusLabel(status, text)).toMatch(/^speech\.status\./);
  expect(statusLabel('NEW', text)).toBe('NEW');
  expect(['NO_ADDRESS', 'NO_KEY', 'NOT_READY', ''].map((problem) => healthText({ ...health, problem } as never, text))).toEqual(['speech.problem.noAddress', 'speech.problem.noKey', 'speech.problem.notReady', 'speech.problem.ok']);
  expect([providerLabel('NEW', text), providerLabel(null, text)]).toEqual(['NEW', '']);
  expect([playTime(65_000), playTime(3_723_000), playTime(-1)]).toEqual(['1:05', '1:02:03', '0:00']);
});

describe('monitoring', () => {
  it('shows the machine, why recordings wait, and tests the connection', async () => {
    seed('WhisperHealth', { whisperHealth: health });
    seed('WhisperMetrics', { whisperMetrics: metrics });
    mutation('WhisperTestConnection').mockResolvedValueOnce({ data: { whisperTestConnection: { ok: true, message: 'Connected.', latency_ms: 12 } } });
    renderWithProviders(<MonitoringPage />);
    for (const shown of ['42%', 'T4 10%', '25%', 'Memory limit reached', 'Recordings are waiting: the processor is busy.']) expect(screen.getByText(shown)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Test connection' });
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Connected. (12 ms)'));
    mutation('WhisperTestConnection').mockResolvedValueOnce({ data: { whisperTestConnection: { ok: true, message: 'Connected.', latency_ms: null } } });
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenLastCalledWith('Connected. (0 ms)'));
    mutation('WhisperTestConnection').mockResolvedValueOnce({ data: { whisperTestConnection: { ok: false, message: 'refused', latency_ms: null } } });
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('refused'));
    mutation('WhisperTestConnection').mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledTimes(2));
  });

  it('says nothing about waiting when nothing waits', () => {
    seed('WhisperMetrics', { whisperMetrics: { ...metrics, deferred: '' } });
    renderWithProviders(<MonitoringPage />);
    expect(screen.queryByText(/Recordings are waiting/)).toBeNull();
  });

  it('is calm on a quiet machine', () => {
    seed('WhisperHealth', { whisperHealth: { ...health, problem: 'NOT_READY', not_ready_reason: 'MODEL_NOT_INSTALLED' } });
    seed('WhisperMetrics', { whisperMetrics: { ...metrics, gpus: [], completed: 0, failed: 0, deferred: 'MEMORY', events: [], real_time_factor: 0.2 } });
    renderWithProviders(<MonitoringPage />);
    for (const shown of ['0%', 'None', 'None since the last start.', 'Recordings are waiting: memory is short.']) expect(screen.getByText(shown)).toBeInTheDocument();
  });
});

describe('models', () => {
  it('asks before switching or removing, and downloads only what was asked for', async () => {
    seed('WhisperModels', { whisperModels: [model({ active: true, loaded: true }), model({ name: 'turbo', can_translate: false }), model({ name: 'tiny', installed: false, error: 'failed' }), model({ name: 'base', installed: false, downloading: true, disk_mb: 50, download_mb: 100 })] });
    renderWithProviders(<ModelsPage />);
    expect(within(screen.getByTestId('model-small')).queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(within(screen.getByTestId('model-base')).getByText('Downloading, 50 of 100 MB')).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('model-tiny')).getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(mutation('DownloadWhisperModel')).toHaveBeenCalledWith({ variables: { name: 'tiny' } }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    const turbo = within(screen.getByTestId('model-turbo'));
    ops.confirm.mockResolvedValueOnce(false);
    fireEvent.click(turbo.getByRole('button', { name: 'Use this model' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(1));
    expect(mutation('ActivateWhisperModel')).not.toHaveBeenCalled();
    fireEvent.click(turbo.getByRole('button', { name: 'Use this model' }));
    await waitFor(() => expect(mutation('ActivateWhisperModel')).toHaveBeenCalledWith({ variables: { name: 'turbo' } }));
    await waitFor(() => expect(turbo.getByRole('button', { name: 'Remove' })).toBeEnabled());
    ops.confirm.mockResolvedValueOnce(false);
    fireEvent.click(turbo.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalledTimes(3));
    expect(mutation('RemoveWhisperModel')).not.toHaveBeenCalled();
    fireEvent.click(turbo.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(mutation('RemoveWhisperModel')).toHaveBeenCalled());
  });

  it('times one on the person’s own latest recording', async () => {
    seed('WhisperModels', { whisperModels: [model()] });
    renderWithProviders(<ModelsPage />);
    const button = screen.getByRole('button', { name: 'Benchmark' });
    h.query.mockResolvedValueOnce({ data: { listTranscriptionJobs: { rows: [] } } });
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith(expect.stringContaining('Studio first')));
    h.query.mockResolvedValueOnce({ data: { listTranscriptionJobs: { rows: [job()] } } });
    mutation('BenchmarkWhisperModel').mockResolvedValueOnce({ data: { benchmarkWhisperModel: { model: 'small', run_ms: 1230, audio_ms: 4000, real_time_factor: 0.3, memory_mb: 900 } } });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('small: 1.2 s for 4 s of audio, 0.3x real time, 900 MB'));
    expect(mutation('BenchmarkWhisperModel')).toHaveBeenCalledWith({ variables: { name: 'small', file_id: 'f1' } });
  });
});

describe('the job queue', () => {
  it('cancels after a yes, runs a failed one again, and opens no words', async () => {
    ops.tableRows = [job({ from_cache: false, completed_at: '2026-12-01T10:01:00.000Z' }), job({ id: 'j2', status: 'TRANSCRIBING', progress: 40, transcript_id: null, detected_language: '' }), job({ id: 'j3', status: 'FAILED', error_message: 'damaged', transcript_id: null })];
    renderWithProviders(<JobsPage />);
    expect(screen.getByTestId('table')).toHaveAttribute('data-filters', '[]');
    expect(screen.queryByRole('button', { name: 'Open transcript' })).toBeNull();
    const running = within(screen.getByTestId('row-j2'));
    expect(running.getByText('40%')).toBeInTheDocument();
    ops.confirm.mockResolvedValueOnce(false);
    fireEvent.click(running.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('CancelTranscription')).not.toHaveBeenCalled();
    fireEvent.click(running.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(mutation('CancelTranscription')).toHaveBeenCalledWith({ variables: { job_id: 'j2' } }));
    fireEvent.click(within(screen.getByTestId('row-j3')).getByRole('button', { name: 'Run again' }));
    await waitFor(() => expect(mutation('RetryTranscription')).toHaveBeenCalledWith({ variables: { job_id: 'j3' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(h.refreshed).toHaveBeenCalled();
  });
});

describe('integrations', () => {
  it('saves one switch over the rest, on the revision it read', async () => {
    seed('SpeechSettings', { speechSettings: settings() });
    renderWithProviders(<IntegrationsPage />);
    const card = within(screen.getByTestId('integration-crm_device_call'));
    expect(card.getByText('Uses Sarvam AI while the local engine is off')).toBeInTheDocument();
    expect(card.getByRole('switch', { name: /paid provider/ })).toBeDisabled();
    fireEvent.click(card.getByRole('switch', { name: 'On' }));
    const base = { enabled: true, provider: 'AUTO', allow_external: false, analyze: false };
    await waitFor(() => expect(mutation('UpdateSpeechIntegration')).toHaveBeenCalledWith({ variables: { key: 'crm_device_call', input: { ...base, enabled: false }, revision: 4 } }));
    await waitFor(() => expect(card.getByRole('switch', { name: /Analyse/ })).toBeEnabled());
    fireEvent.click(card.getByRole('switch', { name: /Analyse/ }));
    await waitFor(() => expect(mutation('UpdateSpeechIntegration')).toHaveBeenLastCalledWith({ variables: { key: 'crm_device_call', input: { ...base, analyze: true }, revision: 4 } }));
    const voice = within(screen.getByTestId('integration-ask'));
    expect(voice.getByRole('switch', { name: /Analyse/ })).toBeDisabled();
    expect(voice.getByText(/The feature keeps the words/)).toBeInTheDocument();
  });

  it('lets a provider be chosen, and paid fallback only while it is on', async () => {
    seed('SpeechSettings', { speechSettings: settings({ external_fallback_enabled: true }) });
    renderWithProviders(<IntegrationsPage />);
    const card = within(screen.getByTestId('integration-crm_device_call'));
    fireEvent.click(card.getByRole('switch', { name: /paid provider/ }));
    await waitFor(() => expect(mutation('UpdateSpeechIntegration')).toHaveBeenCalledWith({ variables: expect.objectContaining({ input: expect.objectContaining({ allow_external: true }) }) }));
    await waitFor(() => expect(card.getByRole('combobox')).not.toHaveAttribute('aria-disabled'));
    fireEvent.mouseDown(card.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'OpenAI' }));
    await waitFor(() => expect(mutation('UpdateSpeechIntegration')).toHaveBeenLastCalledWith({ variables: expect.objectContaining({ input: expect.objectContaining({ provider: 'OPENAI' }) }) }));
  });
});

describe('settings', () => {
  it('saves what changed over everything it does not show', async () => {
    seed('SpeechSettings', { speechSettings: settings({ external_fallback_enabled: true, fallback_provider: 'SARVAM' }) });
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText(/may use Sarvam AI/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Beam size/)).toHaveAccessibleDescription('How many alternatives the engine weighs while it decodes. A higher number is slower.');
    expect(screen.getByLabelText(/Minutes per piece/)).toHaveAccessibleDescription('Long recordings are transcribed in pieces of about this length, cut at a quiet moment.');
    expect(screen.getByLabelText(/processor is above/)).toHaveAccessibleDescription('Batch transcriptions wait while processor use is at or above this.');
    expect(screen.getByLabelText(/memory is above/)).toHaveAccessibleDescription('Batch transcriptions wait while memory use is at or above this.');
    expect(screen.getByLabelText(/Names and words to expect/)).toHaveAccessibleDescription('Given to the engine so it recognises and spells these correctly.');
    expect(screen.getByRole('switch', { name: 'Reduce background noise' })).toHaveAccessibleDescription('Cleans background noise out of a recording before it is transcribed.');
    expect(screen.getByRole('switch', { name: /^Mask phone/ })).toHaveAccessibleDescription('Applies to transcripts made from now on. Stored ones stay as they are.');
    fireEvent.change(screen.getByLabelText(/Beam size/), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Languages to detect/), { target: { value: 'HI, ta' } });
    const save = screen.getByRole('button', { name: 'Save settings' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await waitFor(() => expect(mutation('UpdateSpeechSettings')).toHaveBeenCalled());
    const { input, revision } = mutation('UpdateSpeechSettings').mock.calls[0][0].variables;
    expect(revision).toBe(4);
    expect(input).toMatchObject({ engine: { beam_size: 2, chunk_minutes: 5 }, candidate_languages: ['hi', 'ta'], provider_priority: ['LOCAL_WHISPER', 'SARVAM', 'OPENAI'], criteria: [{ key: 'clarity', weight: 60, guidance: 'g' }, { key: 'closing', weight: 40 }] });
  });

  it('holds the weights to 100 and the key to a yes', async () => {
    seed('SpeechSettings', { speechSettings: settings() });
    renderWithProviders(<SettingsPage />);
    fireEvent.change(screen.getByLabelText(/Weight of Clarity/), { target: { value: '70' } });
    expect(await screen.findByText(/Weights add up to 110%/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled());
    ops.confirm.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Rotate internal key' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('RotateWhisperKey')).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Rotate internal key' }));
    await waitFor(() => expect(mutation('RotateWhisperKey')).toHaveBeenCalled());
  });

  it('keeps the server’s limits', () => {
    const schema = makeSpeechSettingsSchema(text);
    const good = { beam_size: 5, chunk_minutes: 5, idle_unload_minutes: 0, cpu_pause_percent: 85, memory_pause_percent: 90, transcript_retention_days: 0, job_retention_days: 0, denoise: false, redact_sensitive: false, vocabulary: '', languages: '', weights: [100] };
    expect(schema.safeParse(good).success).toBe(true);
    for (const bad of [{ beam_size: 11 }, { beam_size: 1.5 }, { chunk_minutes: '' }, { languages: 'hindi' }, { languages: 'h1' }, { vocabulary: 'x'.repeat(501) }, { weights: [99] }]) expect(schema.safeParse({ ...good, ...bad }).success).toBe(false);
  });
});

describe('the studio', () => {
  const available = { speechAvailability: { available: true, max_file_mb: 1, max_duration_minutes: 120 } };
  const choose = (file: File) => fireEvent.change(screen.getByLabelText('Choose a recording', { selector: 'input' }), { target: { files: [file] } });

  it('sends the file privately, then asks for its transcript', async () => {
    seed('SpeechAvailability', available);
    seed('GetTranscript', result());
    mutation('CreateRecordingUpload').mockResolvedValueOnce({ data: { createRecordingUpload: { upload_id: 'u', upload_url: 'https://server.test/upload?ticket=abc' } } });
    h.upload.mockImplementationOnce(async (_file: File, _pass: unknown, progress: (percent: number) => void) => {
      progress(60);
      return { id: 'file1', mime_type: 'audio/mp4' };
    });
    mutation('TranscribeAudio').mockResolvedValueOnce({ data: { transcribeAudio: job() } });
    renderWithProviders(<StudioPage />);
    expect(screen.getByTestId('table')).toHaveAttribute('data-filters', '[{"field":"integration","op":"eq","value":"speech_studio"}]');
    expect(screen.getByText('Marks who said each part, when the speech service supports it.')).toBeInTheDocument();
    expect(screen.getByText('AI reads the transcript and adds these to the result.')).toBeInTheDocument();
    const file = new File(['sound'], 'call.m4a', { type: 'audio/mp4' });
    choose(file);
    expect(await screen.findByText(/call.m4a/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Transcribe' }));
    await waitFor(() => expect(h.upload).toHaveBeenCalledWith(file, { uploadUrl: 'https://server.test/upload', ticket: 'abc' }, expect.any(Function)));
    await waitFor(() => expect(mutation('TranscribeAudio')).toHaveBeenCalledWith({ variables: { input: { file_id: 'file1', language: 'auto', model: '', task: 'TRANSCRIBE', diarize: false, analyze: true } } }));
    expect(await screen.findByRole('button', { name: /Back to the list/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to the list/ }));
    expect(await screen.findByTestId('studio-form')).toBeInTheDocument();
  });

  it('shows how far the upload is', async () => {
    seed('SpeechAvailability', available);
    mutation('CreateRecordingUpload').mockResolvedValueOnce({ data: { createRecordingUpload: { upload_id: 'u', upload_url: 'https://server.test/upload' } } });
    h.upload.mockImplementationOnce((_file: File, _pass: unknown, progress: (percent: number) => void) => {
      progress(40);
      return new Promise(() => undefined);
    });
    renderWithProviders(<StudioPage />);
    choose(new File(['s'], 'a.wav', { type: 'audio/wav' }));
    fireEvent.click(screen.getByRole('button', { name: 'Transcribe' }));
    expect(await screen.findByRole('progressbar', { name: 'Uploading, 40%' })).toBeInTheDocument();
  });

  it('reads the sound of a video, and says when it could not start', async () => {
    seed('SpeechAvailability', available);
    seed('GetTranscript', result());
    mutation('CreateRecordingUpload').mockResolvedValue({ data: { createRecordingUpload: { upload_id: 'u', upload_url: 'https://server.test/upload' } } });
    h.upload.mockResolvedValue({ id: 'file2', mime_type: 'video/mp4' });
    mutation('TranscribeVideo').mockResolvedValueOnce({ data: {} });
    renderWithProviders(<StudioPage />);
    choose(new File(['v'], 'clip.mp4', { type: '' }));
    fireEvent.click(screen.getByRole('button', { name: 'Transcribe' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The transcription could not be started'));
    mutation('CreateRecordingUpload').mockResolvedValueOnce({ data: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Transcribe' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledTimes(2));
  });

  it('refuses nothing chosen and a file over the limit before anything is sent', async () => {
    seed('SpeechAvailability', available);
    renderWithProviders(<StudioPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Transcribe' }));
    await waitFor(() => expect(screen.getAllByText('Choose a recording').length).toBeGreaterThan(1));
    choose(new File([new Uint8Array(1024 * 1024 + 1)], 'big.wav', { type: 'audio/wav' }));
    expect(await screen.findByText('This recording is larger than 1 MB')).toBeInTheDocument();
    expect(mutation('CreateRecordingUpload')).not.toHaveBeenCalled();
  });

  it('opens an earlier one, and offers no form when nothing can transcribe', async () => {
    seed('SpeechAvailability', { speechAvailability: { ...available.speechAvailability, available: false } });
    seed('GetTranscript', result());
    ops.tableRows = [job()];
    renderWithProviders(<StudioPage />);
    expect(screen.getByText('Nothing can transcribe right now.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open transcript' }));
    expect(await screen.findByText('Conversation analysis')).toBeInTheDocument();
  });
});

describe('a transcript', () => {
  const open = () => renderWithProviders(<StudioPage />, { initialEntries: ['/?job=j1'] });

  it('plays from a line, marks where it is, and finds words', () => {
    seed('GetTranscript', result());
    const playing = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('blocked'));
    open();
    const player = screen.getByLabelText('Recording') as HTMLAudioElement;
    expect(screen.getByText('Asha:')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play from 1:01' }));
    expect(player.currentTime).toBe(61);
    expect(playing).toHaveBeenCalled();
    fireEvent.timeUpdate(player);
    expect(document.querySelector('[aria-current="true"]')).toHaveTextContent('Booking confirm');
    fireEvent.change(screen.getByLabelText('Search in the transcript'), { target: { value: 'booking' } });
    expect(screen.getByText('1 lines match')).toBeInTheDocument();
    expect(screen.queryByText('Namaste ji')).toBeNull();
    playing.mockRestore();
  });

  it('saves a correction on the revision it was read at, without a line that was emptied', async () => {
    seed('GetTranscript', result());
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Correct the text' }));
    fireEvent.change(screen.getByLabelText('Line at 1:01'), { target: { value: ' ' } });
    fireEvent.change(screen.getByLabelText('Line at 0:00'), { target: { value: 'Namaste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save corrections' }));
    await waitFor(() => expect(mutation('UpdateTranscript')).toHaveBeenCalledWith({ variables: { transcript_id: 't1', input: { segments: [{ start_ms: 0, end_ms: 1000, speaker: 'SPEAKER_1', text: 'Namaste' }], speaker_names: [{ speaker: 'SPEAKER_1', name: 'Asha' }], revision: 2 } } }));
    expect(await screen.findByRole('button', { name: 'Correct the text' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Correct the text' }));
    mutation('UpdateTranscript').mockRejectedValueOnce(new Error('changed by someone else'));
    fireEvent.click(screen.getByRole('button', { name: 'Save corrections' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Namaste ji')).toBeInTheDocument();
  });

  it('is saved as a file in each format', async () => {
    seed('GetTranscript', result());
    const create = vi.fn().mockReturnValue('blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    h.query.mockResolvedValue({ data: { exportTranscript: { file_name: 'call.srt', mime_type: 'application/x-subrip', content: '1' } } });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Text', 'Text with times', 'Words with times', 'JSON', 'Subtitles (SRT)', 'Subtitles (VTT)']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Subtitles (SRT)' }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(h.query.mock.calls[0][0].variables).toEqual({ transcript_id: 't1', format: 'SRT' });
    vi.unstubAllGlobals();
  });

  it('without times offers no subtitles and no playback, and says why speakers are missing', () => {
    seed('GetTranscript', result({ media_url: null, transcript: transcript({ timed: false, diarization: 'NO_TOKEN', redacted: true, edited: true, edited_by_name: 'Asha', language: '', speaker_names: [] }) }));
    open();
    expect(screen.getByText(/gave no times/)).toBeInTheDocument();
    expect(screen.getByText(/NO_TOKEN/)).toBeInTheDocument();
    expect(screen.getByText('SPEAKER_1:')).toBeInTheDocument();
    expect(screen.queryByLabelText('Recording')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  });

  it('is deleted only after a yes', async () => {
    seed('GetTranscript', result());
    seed('SpeechAvailability', { speechAvailability: { available: true, max_file_mb: 1, max_duration_minutes: 1 } });
    open();
    ops.confirm.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete transcript' }));
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('DeleteTranscript')).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete transcript' }));
    expect(await screen.findByTestId('studio-form')).toBeInTheDocument();
  });

  it('shows its progress while it is made, and the reason when it failed', () => {
    seed('GetTranscript', result({ transcript: null, analysis: null, job: job({ status: 'TRANSCRIBING', progress: 30, file_name: '' }) }));
    const { unmount } = open();
    expect(screen.getByRole('progressbar', { name: 'Transcribing' })).toHaveAttribute('aria-valuenow', '30');
    expect(h.stop).not.toHaveBeenCalled();
    unmount();
    seed('GetTranscript', result({ transcript: null, analysis: null, job: job({ status: 'FAILED', error_message: 'Nothing could be heard' }) }));
    const failed = open();
    expect(screen.getByText('Nothing could be heard')).toBeInTheDocument();
    expect(h.stop).toHaveBeenCalled();
    failed.unmount();
    seed('GetTranscript', result({ transcript: null, analysis: null, job: job({ status: 'CANCELLED' }) }));
    open();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });

  it('shows what was read from it, what was not scored and why', async () => {
    seed('GetTranscript', result());
    open();
    for (const shown of ['Communication quality: 72 of 100', 'A booking.', '1:01 When? 5 pm', 'Confirm, Asha', 'Not scored: the transcript does not say who spoke', 'Not scored: nothing in the conversation shows it', 'The transcript was corrected after this was read from it.']) expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.getByText(/Interruptions: Not available/)).toBeInTheDocument();
    expect(screen.getByText(/Better: Namaste, kaise hain\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Analyse again' }));
    await waitFor(() => expect(mutation('AnalyzeConversation')).toHaveBeenCalledWith({ variables: { transcript_id: 't1' } }));
  });

  it('offers the analysis when there is none, says when it failed, and shows a plain one', () => {
    seed('GetTranscript', result({ analysis: null }));
    const first = open();
    expect(screen.getByRole('button', { name: 'Analyse the conversation' })).toBeInTheDocument();
    first.unmount();
    seed('GetTranscript', result({ analysis: analysis({ status: 'FAILED', error: 'switched off', metrics: { ...analysis().metrics, words_per_minute: 120, interruptions: 2 } }) }));
    const second = open();
    expect(screen.getByText('The analysis failed. switched off')).toBeInTheDocument();
    expect(screen.getByText('Interruptions: 2')).toBeInTheDocument();
    second.unmount();
    seed('GetTranscript', result({ analysis: analysis({ score: null, outdated: false, outcome: '', next_communication: '', suggestions: [], key_points: [], metrics: null }) }));
    open();
    expect(screen.getByText('Nothing in this conversation could be scored.')).toBeInTheDocument();
  });
});
