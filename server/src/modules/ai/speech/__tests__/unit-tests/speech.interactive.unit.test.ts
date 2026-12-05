/**
 * A voice message our own engine heard nothing in. A clip that is only a tap
 * stays "nothing heard". A clip long enough to hold words goes to a paid engine
 * when one may step in, because the self-hosted engine's silence filter trims
 * quiet browser speech.
 */
jest.mock('node:fs/promises', () => ({ __esModule: true, default: { writeFile: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../integration/speech.integrations', () => ({ speechIntegration: jest.fn(() => ({ key: 'ask_duncit_voice', portal: 'mweb' })) }));
jest.mock('../../settings/speechSettings.service', () => ({
  speechSettingsService: { get: jest.fn().mockResolvedValue({}) },
  effectiveIntegration: jest.fn(() => ({ enabled: true })),
}));
jest.mock('../../provider/provider.registry', () => ({ providersFor: jest.fn() }));
jest.mock('../../job/transcriptionJob.model', () => ({ SpeechJobModel: { create: jest.fn().mockResolvedValue({}) } }));
jest.mock('../../media/speech.media', () => ({ newSpoolPath: jest.fn(() => 'spool/voice'), removeSpooled: jest.fn().mockResolvedValue(undefined), spoolMedia: jest.fn() }));
jest.mock('../../job/speech.run', () => ({ hear: jest.fn() }));
jest.mock('../../provider/whisper.config', () => ({ whisperConfig: jest.fn() }));
jest.mock('../../job/speech.jobs', () => ({ usableIntegration: jest.fn() }));

import { providersFor } from '../../provider/provider.registry';
import { SpeechJobModel } from '../../job/transcriptionJob.model';
import { mayHoldSpeech, SPEECH_MIN_BYTES, transcribeVoice } from '../../speech.interactive';

const providers = providersFor as unknown as jest.Mock;
const created = SpeechJobModel.create as unknown as jest.Mock;
const localTranscribe = jest.fn();
const local = { key: 'LOCAL_WHISPER', external: false, transcribe: localTranscribe };
const paid = { key: 'OPENAI', external: true };

const voice = (bytes: number) => transcribeVoice({ integration: 'ask_duncit_voice', audio: Buffer.alloc(bytes), mimeType: 'audio/webm', userId: 'u' });

beforeEach(() => {
  jest.clearAllMocks();
  localTranscribe.mockResolvedValue({ text: '   ', model: 'turbo', language: 'en', duration_ms: 3000 });
});

describe('mayHoldSpeech', () => {
  it('starts at the minimum size and not a byte before', () => {
    expect(mayHoldSpeech({ audio: Buffer.alloc(SPEECH_MIN_BYTES) })).toBe(true);
    expect(mayHoldSpeech({ audio: Buffer.alloc(SPEECH_MIN_BYTES - 1) })).toBe(false);
  });
});

describe('a voice message our engine hears nothing in', () => {
  it('goes to the paid engine when it is long enough to hold words and one may step in', async () => {
    providers.mockResolvedValue([local, paid]);
    await expect(voice(66_000)).resolves.toEqual({ handled: false });
    // The failure is still on record, so the engine's misses stay visible to operators.
    expect(created).toHaveBeenCalledWith(expect.objectContaining({ status: 'FAILED', error_code: 'NOTHING_HEARD', size_bytes: 66_000 }));
  });

  it('is believed when the clip is only a tap', async () => {
    providers.mockResolvedValue([local, paid]);
    await expect(voice(SPEECH_MIN_BYTES - 1)).resolves.toEqual({ handled: true, ok: false, code: 'NOTHING_HEARD', message: 'Nothing could be heard.' });
  });

  it('stays here when no paid engine may step in, however long it is', async () => {
    providers.mockResolvedValue([local]);
    await expect(voice(66_000)).resolves.toMatchObject({ handled: true, ok: false, code: 'NOTHING_HEARD' });
  });

  it('is unchanged for words that were heard', async () => {
    providers.mockResolvedValue([local, paid]);
    localTranscribe.mockResolvedValue({ text: ' Update my name ', model: 'turbo', language: 'en', duration_ms: 3000 });
    await expect(voice(66_000)).resolves.toEqual({ handled: true, ok: true, text: 'Update my name' });
  });
});
