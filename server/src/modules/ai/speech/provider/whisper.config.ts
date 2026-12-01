import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { trimTrailingSlash } from '@utils/url';
import { SPEECH_PROVIDERS, WHISPER_MODELS, type SpeechProviderKey } from '../speech.constants';

/**
 * The Whisper entry of Tech › Environment Variables, read and checked.
 *
 * Every value is owned by the Tech portal. Two things also come from the
 * container's own environment, because they exist before anybody has opened the
 * portal: where the service is on the Docker network, and the key the deploy
 * generated on the host for the first conversation. A value saved in the portal
 * always wins.
 */

export interface WhisperConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  /** True when the key is the deploy's own and not yet one the portal holds. */
  usingBootstrapKey: boolean;
  defaultLanguage: string;
  timeoutMs: number;
  maxRetries: number;
  maxFileBytes: number;
  maxQueue: number;
  externalFallback: boolean;
  fallbackProvider: SpeechProviderKey | null;
  hfToken: string;
  /** What the container is told to run with (`PUT /v1/config`). */
  engine: Record<string, string | number | boolean>;
}

const MB = 1024 * 1024;

const isOn = (value: string, whenBlank: boolean): boolean => (value.trim() ? /^(true|1|yes|on)$/i.test(value.trim()) : whenBlank);

/** A whole number inside its range; the fallback for a blank, the nearest end for one outside. */
function wholeNumber(value: string, fallback: number, min: number, max: number): number {
  const parsed = Math.trunc(Number(value));
  if (!value.trim() || !Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

const oneOfOr = <T extends string>(value: string, allowed: readonly T[], fallback: T): T =>
  allowed.find((item) => item === value.trim()) ?? fallback;

const providerOf = (value: string): SpeechProviderKey | null =>
  SPEECH_PROVIDERS.find((key) => key === value.trim().toUpperCase() && key !== 'LOCAL_WHISPER') ?? null;

/** Where the compose file says the service is. Unset in local development. */
const internalUrl = (): string => (process.env.WHISPER_INTERNAL_URL ?? '').trim();
/** The key the deploy wrote on the host for both containers. */
const bootstrapKey = (): string => (process.env.WHISPER_BOOTSTRAP_KEY ?? '').trim();

interface Raw {
  enabled: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  device: string;
  computeType: string;
  cpuThreads: string;
  jobs: string;
  language: string;
  vad: string;
  words: string;
  diarization: string;
  fileMb: string;
  minutes: string;
  timeout: string;
  retries: string;
  fallback: string;
  fallbackProvider: string;
  retention: string;
  queue: string;
  hfToken: string;
}

async function readRaw(): Promise<Raw> {
  const [enabled, baseUrl, apiKey, model, device, computeType, cpuThreads, jobs, language, vad, words, diarization, fileMb, minutes, timeout, retries, fallback, fallbackProvider, retention, queue, hfToken] = await Promise.all([
    getRuntimeEnvValue('WHISPER_ENABLED'),
    getRuntimeEnvValue('WHISPER_BASE_URL'),
    getRuntimeEnvValue('WHISPER_INTERNAL_API_KEY'),
    getRuntimeEnvValue('WHISPER_MODEL'),
    getRuntimeEnvValue('WHISPER_DEVICE'),
    getRuntimeEnvValue('WHISPER_COMPUTE_TYPE'),
    getRuntimeEnvValue('WHISPER_CPU_THREADS'),
    getRuntimeEnvValue('WHISPER_MAX_CONCURRENT_JOBS'),
    getRuntimeEnvValue('WHISPER_DEFAULT_LANGUAGE'),
    getRuntimeEnvValue('WHISPER_VAD_ENABLED'),
    getRuntimeEnvValue('WHISPER_WORD_TIMESTAMPS'),
    getRuntimeEnvValue('WHISPER_DIARIZATION_ENABLED'),
    getRuntimeEnvValue('WHISPER_MAX_FILE_SIZE_MB'),
    getRuntimeEnvValue('WHISPER_MAX_DURATION_MINUTES'),
    getRuntimeEnvValue('WHISPER_REQUEST_TIMEOUT_SECONDS'),
    getRuntimeEnvValue('WHISPER_MAX_RETRIES'),
    getRuntimeEnvValue('WHISPER_EXTERNAL_FALLBACK_ENABLED'),
    getRuntimeEnvValue('WHISPER_FALLBACK_PROVIDER'),
    getRuntimeEnvValue('WHISPER_TEMP_RETENTION_HOURS'),
    getRuntimeEnvValue('WHISPER_MAX_QUEUE_SIZE'),
    getRuntimeEnvValue('HF_TOKEN'),
  ]);
  return { enabled, baseUrl, apiKey, model, device, computeType, cpuThreads, jobs, language, vad, words, diarization, fileMb, minutes, timeout, retries, fallback, fallbackProvider, retention, queue, hfToken };
}

export const WHISPER_DEVICES = ['cpu', 'cuda', 'auto'] as const;
export const WHISPER_COMPUTE_TYPES = ['int8', 'int8_float16', 'int8_float32', 'float16', 'float32', 'default'] as const;

/** What is sent to the container; a blank thread count leaves the container's own choice. */
function engineOf(raw: Raw): Record<string, string | number | boolean> {
  return {
    model: oneOfOr(raw.model, WHISPER_MODELS, 'turbo'),
    device: oneOfOr(raw.device, WHISPER_DEVICES, 'cpu'),
    compute_type: oneOfOr(raw.computeType, WHISPER_COMPUTE_TYPES, 'int8'),
    max_concurrent_jobs: wholeNumber(raw.jobs, 1, 1, 8),
    vad_enabled: isOn(raw.vad, true),
    word_timestamps: isOn(raw.words, true),
    diarization_enabled: isOn(raw.diarization, false),
    max_file_size_mb: wholeNumber(raw.fileMb, 100, 1, 1024),
    max_duration_minutes: wholeNumber(raw.minutes, 120, 1, 600),
    temp_retention_hours: wholeNumber(raw.retention, 24, 1, 168),
    max_queue_size: wholeNumber(raw.queue, 50, 1, 1000),
    ...(raw.cpuThreads.trim() ? { cpu_threads: wholeNumber(raw.cpuThreads, 2, 1, 64) } : {}),
  };
}

export async function whisperConfig(): Promise<WhisperConfig> {
  const raw = await readRaw();
  const engine = engineOf(raw);
  const savedKey = raw.apiKey.trim();
  return {
    enabled: isOn(raw.enabled, false),
    baseUrl: trimTrailingSlash(raw.baseUrl.trim() || internalUrl()),
    apiKey: savedKey || bootstrapKey(),
    usingBootstrapKey: !savedKey && bootstrapKey() !== '',
    defaultLanguage: raw.language.trim().toLowerCase() || 'auto',
    timeoutMs: wholeNumber(raw.timeout, 300, 10, 7200) * 1000,
    maxRetries: wholeNumber(raw.retries, 3, 0, 10),
    maxFileBytes: wholeNumber(raw.fileMb, 100, 1, 1024) * MB,
    maxQueue: wholeNumber(raw.queue, 50, 1, 1000),
    externalFallback: isOn(raw.fallback, false),
    fallbackProvider: providerOf(raw.fallbackProvider),
    hfToken: raw.hfToken.trim(),
    engine,
  };
}

/** Why the local engine cannot be used, before asking it anything; '' when it can be asked. */
export function whisperMissing(config: WhisperConfig): string {
  if (!config.enabled) return 'DISABLED';
  if (!config.baseUrl) return 'NO_ADDRESS';
  return config.apiKey ? '' : 'NO_KEY';
}
