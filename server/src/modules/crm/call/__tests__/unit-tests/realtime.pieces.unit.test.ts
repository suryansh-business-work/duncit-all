/**
 * The small parts of the real-time AI call: cutting a streamed reply into
 * speakable pieces, choosing a voice the model accepts and the languages each
 * Sarvam socket speaks, the socket addresses, and reading carrier recordings.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { END_CALL_MARKER, SpeechChunker } from '../../realtime/speech.chunker';
import { pickVoice, realtimeSettings, sttLanguage, ttsLanguage, voicesFor } from '../../realtime/realtime.settings';
import { sttUrl } from '../../realtime/sarvam.stt';
import { rawAudio, ttsUrl } from '../../realtime/sarvam.tts';
import { audioExtension, isVobizMediaUrl } from '../../vobiz/vobiz.recording';

const mockEnv = getRuntimeEnvValue as jest.Mock;

describe('SpeechChunker', () => {
  it('releases each sentence as soon as it ends', () => {
    const c = new SpeechChunker();
    expect(c.push('Namaste! Main Duncit')).toEqual(['Namaste!']);
    expect(c.push(' se bol rahi hoon. Aap')).toEqual(['Main Duncit se bol rahi hoon.']);
    expect(c.finish()).toBe('Aap');
  });

  it('speaks a long clause at its comma instead of waiting for the full stop', () => {
    const c = new SpeechChunker();
    const pieces = c.push('Humare paas Lucknow mein bahut saare community events hain, aur');
    expect(pieces).toEqual(['Humare paas Lucknow mein bahut saare community events hain,']);
  });

  it('lifts the end-of-call marker, even split across deltas, and never speaks it', () => {
    const c = new SpeechChunker();
    expect(c.push('Thank you, bye. [END_')).toEqual(['Thank you, bye.']);
    expect(c.push('CALL]')).toEqual([]);
    expect(c.endRequested).toBe(true);
    expect(c.finish()).toBe('');
    expect(END_CALL_MARKER).toBe('[END_CALL]');
  });

  it('handles Hindi sentence ends', () => {
    expect(new SpeechChunker().push('Dhanyavaad। Phir')).toEqual(['Dhanyavaad।']);
  });
});

describe('voices and languages', () => {
  const settings = { ttsModel: 'bulbul:v3', defaultVoice: 'priya' };

  it('keeps a voice the model has, else the default', () => {
    expect(pickVoice('Shubh', settings)).toBe('shubh');
    expect(pickVoice('anushka', settings)).toBe('priya');
    expect(pickVoice('', settings)).toBe('priya');
    expect(pickVoice(null, { ttsModel: 'bulbul:v3', defaultVoice: 'nobody' })).toBe('shubh');
  });

  it('trusts any voice for a model whose list is not known', () => {
    expect(voicesFor('bulbul:v9')).toEqual([]);
    expect(pickVoice('simran_en_customer', { ttsModel: 'bulbul:v9', defaultVoice: 'x' })).toBe('simran_en_customer');
    expect(pickVoice(undefined, { ttsModel: 'bulbul:v9', defaultVoice: 'x' })).toBe('x');
  });

  it('speaks Hindi for auto (Hinglish), English when asked, and other Indian languages as given', () => {
    expect(ttsLanguage('auto')).toBe('hi-IN');
    expect(ttsLanguage('en-IN')).toBe('en-IN');
    expect(ttsLanguage('en')).toBe('en-IN');
    expect(ttsLanguage('ta-IN')).toBe('ta-IN');
    expect(ttsLanguage('or-IN')).toBe('od-IN');
  });

  it('lets speech-to-text detect the language unless one is pinned', () => {
    expect(sttLanguage('auto')).toBe('auto');
    expect(sttLanguage('')).toBe('auto');
    expect(sttLanguage('hi-IN')).toBe('hi-IN');
    expect(sttLanguage('od-IN')).toBe('or-IN');
  });
});

describe('realtimeSettings', () => {
  it('has working defaults with only the API key set', async () => {
    mockEnv.mockImplementation(async (k: string) => (k === 'SERVAM_AI_API_KEY' ? ' sk ' : ''));
    expect(await realtimeSettings()).toMatchObject({ apiKey: 'sk', sttModel: 'saaras:v4', ttsModel: 'bulbul:v3', defaultVoice: 'priya', endOfTurnMs: 500, maxCallMs: 600_000 });
  });

  it('clamps the end-of-turn silence and the call length', async () => {
    const values: Record<string, string> = { VOBIZ_AI_END_OF_TURN_MS: '50', VOBIZ_AI_MAX_CALL_MINUTES: '600', SERVAM_AI_REALTIME_VOICE: 'Neha' };
    mockEnv.mockImplementation(async (k: string) => values[k] ?? '');
    expect(await realtimeSettings()).toMatchObject({ endOfTurnMs: 200, maxCallMs: 3_600_000, defaultVoice: 'neha' });
  });
});

describe('Sarvam socket addresses and audio', () => {
  it('asks STT for telephone μ-law, fast partials, Hinglish and the configured end of turn', () => {
    const url = new URL(sttUrl({ wsBase: 'wss://api.sarvam.ai', sttModel: 'saaras:v4', endOfTurnMs: 500 }, 'auto'));
    expect(url.pathname).toBe('/speech-to-text-realtime/ws');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      language_code: 'auto',
      model: 'saaras:v4',
      stream_type: 'fast',
      mode: 'codemix',
      endpointing: 'vad',
      encoding: 'mulaw',
      sample_rate: '8000',
      silence_duration_ms: '500',
    });
  });

  it('puts the TTS model in the URL with completion events on', () => {
    expect(ttsUrl({ wsBase: 'wss://api.sarvam.ai', ttsModel: 'bulbul:v3' })).toBe('wss://api.sarvam.ai/text-to-speech/ws?model=bulbul%3Av3&send_completion_event=true');
  });

  it('drops a WAV header from a TTS chunk and passes raw audio through', () => {
    const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(40), Buffer.from([1, 2, 3])]);
    expect([...rawAudio(wav.toString('base64'))]).toEqual([1, 2, 3]);
    expect([...rawAudio(Buffer.from([9, 8]).toString('base64'))]).toEqual([9, 8]);
  });

  it('fetches recordings with credentials only from Vobiz hosts, and names WAV inside .mp3 correctly', () => {
    expect(isVobizMediaUrl('https://media.vobiz.ai/api/v1/Account/MA/Recording/1.mp3')).toBe(true);
    expect(isVobizMediaUrl('https://vobiz.ai.evil.test/r.mp3')).toBe(false);
    expect(isVobizMediaUrl('wss://media.vobiz.ai/r.mp3')).toBe(false);
    expect(isVobizMediaUrl('not a url')).toBe(false);
    expect(audioExtension(Buffer.from('RIFF'))).toBe('wav');
    expect(audioExtension(Buffer.from([0xff, 0xe3, 0, 0]))).toBe('mp3');
  });
});
