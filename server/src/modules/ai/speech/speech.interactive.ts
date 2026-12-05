import fsp from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { logs } from '@observability/log';
import { speechIntegration } from './integration/speech.integrations';
import { hear as hearWith } from './job/speech.run';
import { whisperConfig } from './provider/whisper.config';
import { newSpoolPath, removeSpooled, spoolMedia } from './media/speech.media';
import { providersFor } from './provider/provider.registry';
import { speechSettingsService, effectiveIntegration } from './settings/speechSettings.service';
import { AUTO_LANGUAGE, HINGLISH, SPEECH_LIMITS, type SpeechErrorCode, type SpeechLane, type SpeechProviderKey } from './speech.constants';
import { SpeechFailure, type LoadedMedia, type ProviderTranscript, type TranscriptSegment } from './speech.types';
import { SpeechJobModel } from './job/transcriptionJob.model';
import { usableIntegration } from './job/speech.jobs';

/**
 * A voice message somebody is waiting on. It skips the queue, its words go only
 * to the screen that asked, and what stays here is that it happened: how long,
 * on which engine, for which feature.
 */

export interface VoiceRequest {
  integration: string;
  audio: Buffer;
  mimeType: string;
  language?: string;
  userId: string;
}

export type VoiceOutcome =
  /** The feature's own provider should do it, as it always has. */
  { handled: false } | { handled: true; ok: true; text: string } | { handled: true; ok: false; code: SpeechErrorCode; message: string };

const VOICE_MS = 90_000;

/**
 * Below this a voice message is a tap or a breath (about two seconds of Opus at
 * the bitrates browsers and phones record). Our engine finding no words in a
 * clip that short is believed. A longer one goes to a second engine first.
 */
export const SPEECH_MIN_BYTES = 12 * 1024;

export const mayHoldSpeech = (request: Pick<VoiceRequest, 'audio'>): boolean => request.audio.byteLength >= SPEECH_MIN_BYTES;

interface Done {
  integration: string;
  mimeType: string;
  sizeBytes: number;
  language: string;
  userId: string;
  lane: SpeechLane;
  provider: SpeechProviderKey | null;
  fileName: string;
}

/** That it happened, without the words. */
async function record(done: Done, startedAt: number, heard: ProviderTranscript | null, failure: SpeechFailure | null): Promise<void> {
  await SpeechJobModel.create({
    integration: done.integration,
    portal: speechIntegration(done.integration)?.portal ?? '',
    source_id: '',
    media: { kind: 'MEDIA_URL', value: 'inline' },
    options: { task: 'TRANSCRIBE', language: done.language, word_timestamps: false },
    request_key: `inline:${randomUUID()}`,
    lane: done.lane,
    status: heard ? 'COMPLETED' : 'FAILED',
    active: false,
    progress: heard ? 100 : 0,
    file_name: done.fileName.slice(0, 255),
    mime_type: done.mimeType.slice(0, 100),
    size_bytes: done.sizeBytes,
    requested_by: done.userId,
    provider: done.provider,
    model: heard?.model ?? '',
    detected_language: heard?.language ?? '',
    duration_ms: heard?.duration_ms ?? 0,
    processing_ms: Date.now() - startedAt,
    error_code: failure?.code ?? '',
    error_message: failure?.message.slice(0, 500) ?? '',
    attempts: 1,
    delivered: true,
    started_at: new Date(startedAt),
    completed_at: new Date(),
  }).catch((error: unknown) => logs.server.warn('speech', 'inline.record', { error }));
}

const CODE = /^[a-z]{2,3}$/;

/** A language as the engine takes it: "hi-IN" is hi, and anything unreadable is worked out from the sound. */
export function plainLanguage(language: string | undefined): string {
  const code = (language ?? '').trim().toLowerCase().split('-')[0];
  return code === HINGLISH || CODE.test(code) ? code : AUTO_LANGUAGE;
}

const voiceDone = (request: VoiceRequest): Done => ({
  integration: request.integration,
  mimeType: request.mimeType,
  sizeBytes: request.audio.byteLength,
  language: plainLanguage(request.language),
  userId: request.userId,
  lane: 'INTERACTIVE',
  provider: 'LOCAL_WHISPER',
  fileName: '',
});

const asFailure = (error: unknown, what: string): SpeechFailure => {
  if (error instanceof SpeechFailure) return error;
  logs.server.error('speech', 'inline', { error });
  return new SpeechFailure('INTERNAL', what);
};

function withinTime<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new SpeechFailure('TIMED_OUT', 'The voice message took too long to read.')), VOICE_MS);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/** Whether our own engine answers this integration's voice messages right now, and whether a paid one may step in. */
async function choice(key: string): Promise<{ local: boolean; mayLeave: boolean }> {
  const integration = speechIntegration(key);
  const settings = await speechSettingsService.get();
  if (!integration || !effectiveIntegration(settings, key).enabled) return { local: false, mayLeave: true };
  const providers = await providersFor(integration, settings);
  return { local: providers[0]?.key === 'LOCAL_WHISPER', mayLeave: providers.some((provider) => provider.external) };
}

async function hear(request: VoiceRequest): Promise<ProviderTranscript> {
  const integration = speechIntegration(request.integration);
  if (!integration) throw new SpeechFailure('INTEGRATION_OFF', 'Unknown integration.');
  const filePath = newSpoolPath();
  try {
    await fsp.writeFile(filePath, request.audio);
    const [local] = (await providersFor(integration, await speechSettingsService.get())).filter((provider) => provider.key === 'LOCAL_WHISPER');
    if (!local) throw new SpeechFailure('PROVIDER_UNAVAILABLE', 'The speech service is not available.');
    const heard = await withinTime(
      local.transcribe({
        filePath,
        fileName: 'voice',
        mimeType: request.mimeType,
        sizeBytes: request.audio.byteLength,
        language: plainLanguage(request.language),
        task: 'TRANSCRIBE',
        lane: 'INTERACTIVE',
        model: '',
        wordTimestamps: false,
        diarize: false,
        denoise: false,
        prompt: '',
        clientJobId: randomUUID(),
      })
    );
    if (!heard.text.trim()) throw new SpeechFailure('NOTHING_HEARD', 'Nothing could be heard.');
    return heard;
  } finally {
    await removeSpooled(filePath);
  }
}

/** Turn a voice message into text on our own engine, or say it is the caller's to do. */
export async function transcribeVoice(request: VoiceRequest): Promise<VoiceOutcome> {
  const { local, mayLeave } = await choice(request.integration);
  if (!local || request.audio.byteLength > SPEECH_LIMITS.interactiveMaxBytes) return { handled: false };
  const startedAt = Date.now();
  try {
    const heard = await hear(request);
    await record(voiceDone(request), startedAt, heard, null);
    return { handled: true, ok: true, text: heard.text.trim() };
  } catch (error) {
    const failure = asFailure(error, 'The voice message could not be read.');
    await record(voiceDone(request), startedAt, null, failure);
    // The caller's own provider may try anything else, if it is allowed to, and "nothing heard" too when the
    // clip is long enough to hold words: our engine's silence filter trims quiet browser speech, and members
    // were told "could not catch that" for sentences they had said.
    if (mayLeave && (failure.code !== 'NOTHING_HEARD' || mayHoldSpeech(request))) return { handled: false };
    return { handled: true, ok: false, code: failure.code, message: failure.message };
  }
}

export interface InlineRequest {
  integration: string;
  bytes?: Buffer;
  /** An address in the media store; anything else is refused. */
  url?: string;
  fileName: string;
  mimeType: string;
  language?: string;
  userId: string;
}

export type InlineOutcome =
  | { ok: true; provider: string; timed: boolean; segments: TranscriptSegment[]; message: string }
  | { ok: false; provider: string; timed: false; segments: never[]; message: string };

async function spoolInline(request: InlineRequest): Promise<LoadedMedia & { path: string }> {
  const { maxFileBytes } = await whisperConfig();
  if (!request.bytes) return spoolMedia({ kind: 'MEDIA_URL', value: request.url ?? '' }, maxFileBytes);
  if (request.bytes.byteLength > maxFileBytes) throw new SpeechFailure('FILE_TOO_LARGE', 'That recording is too large.');
  const path = newSpoolPath();
  await fsp.writeFile(path, request.bytes);
  return { path, fileName: request.fileName, mimeType: request.mimeType, sizeBytes: request.bytes.byteLength };
}

/** Transcribe while the caller waits, for a feature that keeps the words on its own record. Same provider rules as the queue. */
export async function transcribeInline(request: InlineRequest): Promise<InlineOutcome> {
  const startedAt = Date.now();
  const language = plainLanguage(request.language);
  const done: Done = { integration: request.integration, mimeType: request.mimeType, sizeBytes: 0, language, userId: request.userId, lane: 'BATCH', provider: null, fileName: request.fileName };
  const integration = await usableIntegration(request.integration);
  let filePath = '';
  try {
    const media = await spoolInline(request);
    filePath = media.path;
    done.sizeBytes = media.sizeBytes;
    const providers = await providersFor(integration, await speechSettingsService.get());
    const heard = await hearWith(
      providers,
      { filePath, fileName: request.fileName, mimeType: request.mimeType || media.mimeType, sizeBytes: media.sizeBytes, language, task: 'TRANSCRIBE', lane: 'BATCH', model: '', wordTimestamps: true, diarize: false, denoise: false, prompt: '', clientJobId: randomUUID() },
      {}
    );
    done.provider = heard.provider;
    await record(done, startedAt, heard.transcript, null);
    return { ok: true, provider: heard.provider, timed: heard.transcript.timed, segments: heard.transcript.segments, message: '' };
  } catch (error) {
    const failure = asFailure(error, 'The recording could not be transcribed.');
    await record(done, startedAt, null, failure);
    return { ok: false, provider: 'speech', timed: false, segments: [], message: failure.message };
  } finally {
    if (filePath) await removeSpooled(filePath);
  }
}
