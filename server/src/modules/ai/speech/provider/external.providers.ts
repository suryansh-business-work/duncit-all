import fsp from 'node:fs/promises';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { OPENAI_TASKS, openAiTaskKind } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { readError, resolveConfig } from '@services/openai/openai.client';
import { MAX_TRANSCRIBE_BYTES, servamService, type ServamCue } from '@services/servam/servam.service';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { describeFetchFailure } from '@utils/outboundFetch';
import { AUTO_LANGUAGE, HINGLISH, MIXED_LANGUAGE } from '../speech.constants';
import { SpeechFailure, type ProviderTranscript, type SpeechProvider, type TranscribeRequest, type TranscriptSegment } from '../speech.types';

/**
 * The paid providers Duncit already uses, behind the same interface. They are
 * reached only where an administrator chose them, or allowed them as a fallback.
 */

const TASK = 'speech.transcribe' as const;
const OPENAI_MAX_BYTES = 25 * 1024 * 1024;

const tooLarge = (megabytes: number) => new SpeechFailure('FILE_TOO_LARGE', `This provider takes recordings up to ${megabytes} MB.`);

function refuseTranslation(request: TranscribeRequest): void {
  if (request.task === 'TRANSLATE') throw new SpeechFailure('PROVIDER_REJECTED', 'This provider does not translate. Use the local engine.');
}

const segmentOf = (cue: ServamCue): TranscriptSegment => ({ start_ms: cue.start_ms, end_ms: cue.end_ms, text: cue.text, speaker: null, confidence: null, words: [] });

/** The text as one untimed line, for a provider that sent no times. */
const untimed = (text: string): TranscriptSegment[] => [{ start_ms: 0, end_ms: 0, text, speaker: null, confidence: null, words: [] }];

/** A language the engine has to work out itself: one guess for the file, or one per phrase (our own engine only). */
const unknownLanguage = (language: string): boolean => language === AUTO_LANGUAGE || language === MIXED_LANGUAGE;

/** Sarvam takes a BCP-47 tag; Hinglish is Hindi to it, and it keeps the mix itself. */
function sarvamLanguage(language: string): string | null {
  if (unknownLanguage(language)) return null;
  if (language === HINGLISH) return 'hi-IN';
  return language.includes('-') ? language : `${language}-IN`;
}

export const sarvamProvider: SpeechProvider = {
  key: 'SARVAM',
  label: 'Sarvam AI',
  external: true,

  async unavailableReason() {
    return (await getRuntimeEnvValue('SERVAM_AI_API_KEY')) ? '' : 'NO_KEY';
  },

  async transcribe(request): Promise<ProviderTranscript> {
    refuseTranslation(request);
    if (request.sizeBytes > MAX_TRANSCRIBE_BYTES) throw tooLarge(25);
    const result = await servamService.transcribe({
      bytes: await fsp.readFile(request.filePath),
      fileName: request.fileName,
      contentType: request.mimeType || undefined,
      language: sarvamLanguage(request.language),
      withTimestamps: true,
    });
    if (!result.ok) throw new SpeechFailure(result.message.includes('empty transcript') ? 'NOTHING_HEARD' : 'PROVIDER_UNAVAILABLE', result.message);
    const text = result.transcript ?? '';
    const cues = result.cues ?? [];
    return {
      text,
      segments: cues.length > 0 ? cues.map(segmentOf) : untimed(text),
      language: (result.language_code ?? '').split('-')[0],
      language_probability: null,
      duration_ms: cues.at(-1)?.end_ms ?? 0,
      model: 'saaras',
      timed: cues.length > 0,
      diarization: request.diarize ? 'NOT_SUPPORTED' : '',
    };
  },
};

interface OpenAiPayload {
  text?: unknown;
  language?: unknown;
  duration?: unknown;
  segments?: { start?: unknown; end?: unknown; text?: unknown }[];
}

const toMs = (seconds: unknown): number => Math.max(0, Math.round((Number(seconds) || 0) * 1000));

function openAiSegments(payload: OpenAiPayload): TranscriptSegment[] {
  return (payload.segments ?? [])
    .map((part) => ({ start_ms: toMs(part.start), end_ms: toMs(part.end), text: typeof part.text === 'string' ? part.text.trim() : '', speaker: null, confidence: null, words: [] }))
    .filter((segment) => segment.text !== '');
}

/** Only whisper-1 returns times; the newer models refuse `verbose_json`. */
const givesTimes = (model: string): boolean => model.startsWith('whisper');

async function openAiForm(request: TranscribeRequest, model: string): Promise<FormData> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(await fsp.readFile(request.filePath))], { type: request.mimeType || 'application/octet-stream' }), request.fileName || 'audio');
  form.append('model', model);
  form.append('response_format', givesTimes(model) ? 'verbose_json' : 'json');
  if (!unknownLanguage(request.language)) form.append('language', request.language === HINGLISH ? 'hi' : request.language.split('-')[0]);
  if (request.prompt) form.append('prompt', request.prompt);
  return form;
}

async function recordUsage(model: string, status: 'SUCCESS' | 'FAILED', startedAt: number, detail: string, error = ''): Promise<void> {
  await openAiUsageService
    .recordUsage({
      task: TASK,
      task_label: OPENAI_TASKS[TASK].label,
      module: OPENAI_TASKS[TASK].module,
      detail,
      model,
      status,
      http_status: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      total_tokens: 0,
      duration_ms: Date.now() - startedAt,
      request_preview: detail,
      response_preview: '',
      error_message: error,
    })
    .catch(() => undefined);
}

async function openAiConfig() {
  const config = await resolveConfig('', openAiTaskKind(TASK));
  return config.apiKey && config.provider === 'OpenAI' ? config : null;
}

export const openAiProvider: SpeechProvider = {
  key: 'OPENAI',
  label: 'OpenAI',
  external: true,

  async unavailableReason() {
    if (!(await isAiFeatureEnabled(TASK))) return 'DISABLED';
    return (await openAiConfig()) ? '' : 'NO_KEY';
  },

  async transcribe(request): Promise<ProviderTranscript> {
    refuseTranslation(request);
    if (request.sizeBytes > OPENAI_MAX_BYTES) throw tooLarge(25);
    const config = await openAiConfig();
    if (!config) throw new SpeechFailure('PROVIDER_UNAVAILABLE', 'OpenAI transcription is not configured.');
    const startedAt = Date.now();
    const detail = `recording · ${request.sizeBytes} bytes`;
    let res: Response;
    try {
      res = await fetch(`${config.base}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${config.apiKey}` }, body: await openAiForm(request, config.model) });
    } catch (error) {
      const reason = describeFetchFailure(error) ?? 'network error';
      await recordUsage(config.model, 'FAILED', startedAt, detail, reason);
      throw new SpeechFailure('PROVIDER_UNAVAILABLE', `OpenAI could not be reached (${reason}).`);
    }
    if (!res.ok) {
      const message = await readError(res);
      await recordUsage(config.model, 'FAILED', startedAt, detail, message);
      throw new SpeechFailure(res.status >= 500 || res.status === 429 ? 'PROVIDER_UNAVAILABLE' : 'PROVIDER_REJECTED', message);
    }
    const payload = (await res.json().catch(() => ({}))) as OpenAiPayload;
    const text = typeof payload.text === 'string' ? payload.text.trim() : '';
    await recordUsage(config.model, text ? 'SUCCESS' : 'FAILED', startedAt, detail);
    if (!text) throw new SpeechFailure('NOTHING_HEARD', 'Nothing could be heard in the recording.');
    const segments = openAiSegments(payload);
    return {
      text,
      segments: segments.length > 0 ? segments : untimed(text),
      language: typeof payload.language === 'string' ? payload.language : '',
      language_probability: null,
      duration_ms: toMs(payload.duration),
      model: config.model,
      timed: segments.length > 0,
      diarization: request.diarize ? 'NOT_SUPPORTED' : '',
    };
  },
};
