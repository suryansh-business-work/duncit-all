import { getRuntimeEnvValue } from '@config/runtimeEnv';

/**
 * The real-time voice stack's settings: Sarvam's streaming speech-to-text and
 * text-to-speech models (SERVAM entry) and how the AI call behaves on the line
 * (VOBIZ entry). Every value has a working default, so a fresh install calls
 * with nothing but the two API keys set.
 */

export const SARVAM_WS_BASE = 'wss://api.sarvam.ai';
export const DEFAULT_REALTIME_STT_MODEL = 'saaras:v4';
export const DEFAULT_REALTIME_TTS_MODEL = 'bulbul:v3';
export const DEFAULT_REALTIME_VOICE = 'priya';
/** Silence that ends the lead's turn. Sarvam's own guide: 500 ms cut end-of-turn by half a second. */
const DEFAULT_END_OF_TURN_MS = 500;
const DEFAULT_MAX_MINUTES = 10;

/**
 * Bulbul v3's speakers (Sarvam's model page, 2026-12). Names are lowercase and
 * belong to one model: v2's `anushka` and friends are refused by v3. A model
 * whose list is not known here offers its default voice only.
 */
export const REALTIME_VOICES: Readonly<Record<string, readonly string[]>> = {
  'bulbul:v3': [
    'shubh', 'aditya', 'ritu', 'priya', 'neha', 'rahul', 'pooja', 'rohan', 'simran', 'kavya', 'amit', 'dev', 'ishita',
    'shreya', 'ratan', 'varun', 'manan', 'sumit', 'roopa', 'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tanya',
    'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'shruti', 'suhani', 'mohit', 'kavitha', 'rehan', 'soham', 'rupali',
  ],
};

export interface RealtimeSettings {
  apiKey: string;
  wsBase: string;
  sttModel: string;
  ttsModel: string;
  defaultVoice: string;
  endOfTurnMs: number;
  maxCallMs: number;
}

const positiveInt = (raw: string, fallback: number, min: number, max: number): number => {
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, min), max) : fallback;
};

export async function realtimeSettings(): Promise<RealtimeSettings> {
  const [apiKey, stt, tts, voice, endOfTurn, maxMinutes] = await Promise.all([
    getRuntimeEnvValue('SERVAM_AI_API_KEY'),
    getRuntimeEnvValue('SERVAM_AI_REALTIME_STT_MODEL'),
    getRuntimeEnvValue('SERVAM_AI_REALTIME_TTS_MODEL'),
    getRuntimeEnvValue('SERVAM_AI_REALTIME_VOICE'),
    getRuntimeEnvValue('VOBIZ_AI_END_OF_TURN_MS'),
    getRuntimeEnvValue('VOBIZ_AI_MAX_CALL_MINUTES'),
  ]);
  const ttsModel = tts.trim() || DEFAULT_REALTIME_TTS_MODEL;
  return {
    apiKey: apiKey.trim(),
    wsBase: SARVAM_WS_BASE,
    sttModel: stt.trim() || DEFAULT_REALTIME_STT_MODEL,
    ttsModel,
    defaultVoice: voice.trim().toLowerCase() || DEFAULT_REALTIME_VOICE,
    endOfTurnMs: positiveInt(endOfTurn, DEFAULT_END_OF_TURN_MS, 200, 3000),
    maxCallMs: positiveInt(maxMinutes, DEFAULT_MAX_MINUTES, 1, 60) * 60_000,
  };
}

/** The voices the configured model offers; [] when its list is not known here. */
export const voicesFor = (ttsModel: string): readonly string[] => REALTIME_VOICES[ttsModel] ?? [];

/**
 * A voice the model will accept: the one asked for when the model has it,
 * else the configured default. An unknown model is trusted with what it is given.
 */
export function pickVoice(requested: string | null | undefined, settings: Pick<RealtimeSettings, 'ttsModel' | 'defaultVoice'>): string {
  const wanted = (requested ?? '').trim().toLowerCase();
  const known = voicesFor(settings.ttsModel);
  if (known.length === 0) return wanted || settings.defaultVoice;
  if (wanted && known.includes(wanted)) return wanted;
  return known.includes(settings.defaultVoice) ? settings.defaultVoice : known[0];
}

/** Sarvam TTS speaks one language per connection: Hindi carries Hinglish; English when asked. */
export function ttsLanguage(language: string | null | undefined): string {
  const lang = (language ?? '').toLowerCase();
  if (/^[a-z]{2,3}-in$/.test(lang) && lang !== 'en-in') return lang === 'or-in' ? 'od-IN' : `${lang.slice(0, -3)}-IN`;
  return lang.startsWith('en') ? 'en-IN' : 'hi-IN';
}

/** Streaming STT language: `auto` detects; a BCP-47 code pins it (Odia is `or-IN` on this endpoint). */
export function sttLanguage(language: string | null | undefined): string {
  const lang = (language ?? '').trim();
  if (!lang || lang.toLowerCase() === 'auto') return 'auto';
  return lang.toLowerCase() === 'od-in' ? 'or-IN' : lang;
}
