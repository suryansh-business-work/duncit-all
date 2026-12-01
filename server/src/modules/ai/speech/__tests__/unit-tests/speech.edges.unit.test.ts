/** The edges of the speech service's rules: what a transcript, a setting or an order looks like when a part of it is missing. */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('../../provider/local.provider', () => ({ localProvider: { key: 'LOCAL_WHISPER', unavailableReason: jest.fn(async () => '') } }));
jest.mock('../../provider/external.providers', () => ({
  sarvamProvider: { key: 'SARVAM', unavailableReason: jest.fn(async () => '') },
  openAiProvider: { key: 'OPENAI', unavailableReason: jest.fn(async () => 'NO_KEY') },
}));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { measure } from '../../analysis/speech.metrics';
import { registerSpeechIntegration, type SpeechIntegration } from '../../integration/speech.integrations';
import { providersFor } from '../../provider/provider.registry';
import { whisperConfig, whisperMissing } from '../../provider/whisper.config';
import { effectiveIntegration } from '../../settings/speechSettings.service';
import { SPEECH_SETTINGS_DEFAULTS } from '../../settings/speechSettings.defaults';
import type { SpeechSettings } from '../../settings/speechSettings.defaults';
import type { ProviderTranscript, TranscriptSegment } from '../../speech.types';
import { exportTranscript, type ExportSource } from '../../transcript/transcript.formats';
import { redactTranscript } from '../../transcript/transcript.redact';

const line = (start_ms: number, end_ms: number, text: string, speaker: string | null = null): TranscriptSegment => ({ start_ms, end_ms, text, speaker, confidence: 0.9, words: [] });
const word = (text: string, confidence: number | null) => ({ start_ms: 0, end_ms: 1, text, confidence });
const source = (segments: TranscriptSegment[]): ExportSource => ({ text: 'x', language: 'hi', duration_ms: 1, model: 'm', provider: 'SARVAM', timed: true, segments, speaker_names: { S1: 'Asha' } });

describe('writing out', () => {
  it('leaves the confidence of a word empty when the provider gave none', () => {
    expect(exportTranscript(source([{ ...line(0, 1, 'a b'), words: [word('a', 0), word('b', null)] }]), 'WORDS').content.split('\n').slice(1)).toEqual(['0\t1\ta\t0', '0\t1\tb\t']);
  });

  it('names a line’s speaker only when they were named, and only when there is one', () => {
    const { segments } = JSON.parse(exportTranscript(source([line(0, 1, 'a', 'S1'), line(1, 2, 'b', 'S2'), line(2, 3, 'c')]), 'JSON').content) as { segments: { speaker_name: string | null }[] };
    expect(segments.map((segment) => segment.speaker_name)).toEqual(['Asha', null, null]);
  });
});

describe('masking', () => {
  it('blanks the words of a line it changed, and leaves every other line exactly as it was', () => {
    const kept = { ...line(0, 1, 'See you at 5'), words: [word('See', 1)] };
    const changed = { ...line(1, 2, 'Call 98765 43210 now'), words: [word('98765', 1)] };
    const masked = redactTranscript({ text: 'See you at 5 Call 98765 43210 now', segments: [kept, changed] } as ProviderTranscript);
    expect(masked.text).toBe('See you at 5 Call [number] now');
    expect(masked.segments[0]).toBe(kept);
    expect(masked.segments[1]).toMatchObject({ text: 'Call [number] now', words: [] });
  });
});

describe('measuring', () => {
  const of = (segments: TranscriptSegment[]) => measure({ segments, duration_ms: 0, timed: true });

  it('counts a line inside another once, and one with no length not at all', () => {
    expect(of([line(0, 5000, 'a'), line(1000, 2000, 'b')]).speech_ms).toBe(5000);
    expect(of([line(0, 0, 'a')])).toMatchObject({ speech_ms: 0, words_per_minute: null });
  });

  it('gives two speakers of no length no share, rather than dividing by nothing', () => {
    expect(of([line(0, 0, 'hello there', 'S1'), line(0, 0, 'hi', 'S2')]).speakers).toEqual([
      { speaker: 'S1', speaking_ms: 0, share: 0, words: 2 },
      { speaker: 'S2', speaking_ms: 0, share: 0, words: 1 },
    ]);
  });

  it('adds up one speaker’s lines, and a line that ends before it starts takes nothing away', () => {
    const { speakers } = of([line(0, 1000, 'a', 'S1'), line(1000, 4000, 'b', 'S2'), line(5000, 4500, 'c d', 'S1')]);
    expect(speakers).toEqual([
      { speaker: 'S2', speaking_ms: 3000, share: 75, words: 1 },
      { speaker: 'S1', speaking_ms: 1000, share: 25, words: 3 },
    ]);
  });
});

describe('the engine’s configuration', () => {
  const env = getRuntimeEnvValue as jest.Mock;
  const read = (values: Record<string, string>) => {
    env.mockImplementation(async (key: string) => values[key] ?? '');
    return whisperConfig();
  };

  beforeEach(() => {
    delete process.env.WHISPER_INTERNAL_URL;
    delete process.env.WHISPER_BOOTSTRAP_KEY;
  });
  afterAll(() => {
    delete process.env.WHISPER_INTERNAL_URL;
    delete process.env.WHISPER_BOOTSTRAP_KEY;
  });

  it('is off, and says what is missing in the order to fix it, until it is set up', async () => {
    expect(whisperMissing(await read({}))).toBe('DISABLED');
    expect(whisperMissing(await read({ WHISPER_ENABLED: 'yes' }))).toBe('NO_ADDRESS');
    expect(whisperMissing(await read({ WHISPER_ENABLED: '1', WHISPER_BASE_URL: 'http://w:1/' }))).toBe('NO_KEY');
    expect(whisperMissing(await read({ WHISPER_ENABLED: 'on', WHISPER_BASE_URL: 'http://w:1/', WHISPER_INTERNAL_API_KEY: 'k' }))).toBe('');
  });

  it('uses the host’s address and key until the portal has its own', async () => {
    process.env.WHISPER_INTERNAL_URL = ' http://host:1/ ';
    process.env.WHISPER_BOOTSTRAP_KEY = ' boot ';
    expect(await read({ WHISPER_ENABLED: 'true' })).toMatchObject({ baseUrl: 'http://host:1', apiKey: 'boot', usingBootstrapKey: true, defaultLanguage: 'auto' });
    expect(await read({ WHISPER_INTERNAL_API_KEY: 'own', WHISPER_BASE_URL: 'http://own:2', WHISPER_DEFAULT_LANGUAGE: ' HI ' })).toMatchObject({ baseUrl: 'http://own:2', apiKey: 'own', usingBootstrapKey: false, defaultLanguage: 'hi' });
  });

  it('keeps every number in range, and leaves the thread count to the container unless it is given', async () => {
    const config = await read({ WHISPER_CPU_THREADS: '999', WHISPER_MAX_RETRIES: '-3', WHISPER_MAX_QUEUE_SIZE: 'many', WHISPER_DEVICE: 'tpu' });
    expect(config).toMatchObject({ maxRetries: 0, maxQueue: 50, engine: { cpu_threads: 64, device: 'cpu' } });
    expect((await read({})).engine).not.toHaveProperty('cpu_threads');
  });

  it('falls back only to a paid provider that exists', async () => {
    expect(await read({ WHISPER_FALLBACK_PROVIDER: ' sarvam ' })).toMatchObject({ fallbackProvider: 'SARVAM' });
    for (const value of ['local_whisper', 'nobody']) expect(await read({ WHISPER_FALLBACK_PROVIDER: value })).toMatchObject({ fallbackProvider: null });
  });
});

describe('who transcribes', () => {
  const env = getRuntimeEnvValue as jest.Mock;
  const integration = (over: Partial<SpeechIntegration> = {}) => {
    const row: SpeechIntegration = { key: 'edge_call', portal: 'crm', label: 'Edge', description: 'x', default_enabled: true, lane: 'BATCH', legacy_provider: 'SARVAM', ephemeral: false, read_roles: [], ...over };
    registerSpeechIntegration(row);
    return row;
  };
  const settings = (over: object = {}) => ({ ...SPEECH_SETTINGS_DEFAULTS, integrations: {}, ...over }) as unknown as SpeechSettings;
  const names = async (row: SpeechIntegration, given = settings()) => (await providersFor(row, given)).map(({ key }) => key);
  const on = (values: Record<string, string>) => env.mockImplementation(async (key: string) => values[key] ?? '');

  it('is what a feature used before, while our own engine is off, or nobody when it used nothing', async () => {
    on({});
    expect(await names(integration())).toEqual(['SARVAM']);
    expect(await names(integration({ legacy_provider: null }))).toEqual([]);
  });

  it('is our own engine alone, unless both the entry and the feature let a recording leave', async () => {
    const allowed = settings({ integrations: { edge_call: { allow_external: true } } });
    on({ WHISPER_ENABLED: 'true', WHISPER_EXTERNAL_FALLBACK_ENABLED: 'true' });
    expect(await names(integration())).toEqual(['LOCAL_WHISPER']);
    on({ WHISPER_ENABLED: 'true' });
    expect(await names(integration(), allowed)).toEqual(['LOCAL_WHISPER']);
    on({ WHISPER_ENABLED: 'true', WHISPER_EXTERNAL_FALLBACK_ENABLED: 'true' });
    expect(await names(integration(), allowed)).toEqual(['LOCAL_WHISPER', 'SARVAM']);
    on({ WHISPER_ENABLED: 'true', WHISPER_EXTERNAL_FALLBACK_ENABLED: 'true', WHISPER_FALLBACK_PROVIDER: 'OPENAI' });
    expect(await names(integration(), allowed)).toEqual(['LOCAL_WHISPER']);
  });

  it('is the provider an administrator named, and nobody else when it cannot', async () => {
    on({ WHISPER_ENABLED: 'true' });
    expect(await names(integration(), settings({ integrations: { edge_call: { provider: 'SARVAM' } } }))).toEqual(['SARVAM']);
    expect(await names(integration(), settings({ integrations: { edge_call: { provider: 'OPENAI' } } }))).toEqual([]);
  });

  it('a feature nobody registered is off until somebody says otherwise', () => {
    expect(effectiveIntegration(settings(), 'never_registered')).toEqual({ enabled: false, provider: 'AUTO', allow_external: false, analyze: false });
    expect(effectiveIntegration(settings({ integrations: { never_registered: { enabled: true, analyze: true } } }), 'never_registered')).toMatchObject({ enabled: true, analyze: true });
  });
});
