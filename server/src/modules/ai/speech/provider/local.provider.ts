import { SpeechCancelled, SpeechFailure, type ProviderHooks, type ProviderTranscript, type SpeechProvider, type TranscribeRequest } from '../speech.types';
import { callWhisper, codeOfWhisper, sendFile, WhisperRefusal, type WhisperJob, type WhisperResult } from './whisper.client';
import { whisperConfig, whisperMissing } from './whisper.config';
import { speechSettingsService } from '../settings/speechSettings.service';

/**
 * Our own Faster-Whisper container. The recording is streamed to it, the work
 * is watched until it ends, and the result is read once.
 */

const POLL_MS = { BATCH: 2000, INTERACTIVE: 400 } as const;
/** A poll that fails while the container restarts is forgiven this many times in a row. */
const MAX_POLL_FAILURES = 5;

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function optionsFor(request: TranscribeRequest): Promise<Record<string, unknown>> {
  const settings = await speechSettingsService.get();
  return {
    client_job_id: request.clientJobId,
    model: request.model,
    language: request.language,
    task: request.task === 'TRANSLATE' ? 'translate' : 'transcribe',
    lane: request.lane === 'INTERACTIVE' ? 'interactive' : 'batch',
    word_timestamps: request.wordTimestamps,
    diarize: request.diarize,
    denoise: request.denoise || settings.engine.denoise,
    prompt: request.prompt || settings.vocabulary,
    candidate_languages: settings.candidate_languages,
  };
}

const stageOf = (state: WhisperJob['state']) => (state === 'DIARIZING' || state === 'TRANSCRIBING' ? state : 'PREPROCESSING');

async function cancelQuietly(jobId: string): Promise<void> {
  await callWhisper(`/v1/jobs/${jobId}`, { method: 'DELETE' }).catch(() => undefined);
}

interface Watch {
  jobId: string;
  request: TranscribeRequest;
  hooks: ProviderHooks;
  deadline: number;
  failures: number;
}

async function readJob(watch: Watch): Promise<WhisperJob | null> {
  try {
    const job = await callWhisper<WhisperJob>(`/v1/jobs/${watch.jobId}`);
    watch.failures = 0;
    return job;
  } catch (error) {
    watch.failures += 1;
    // The container restarted and lost it: the attempt is over, and the next one sends the file again.
    const gone = error instanceof WhisperRefusal && error.whisperCode === 'JOB_NOT_FOUND';
    if (gone || watch.failures >= MAX_POLL_FAILURES) throw error;
    return null;
  }
}

/** Follow the job to its end. Resolves when it completed; anything else throws. */
async function follow(watch: Watch): Promise<void> {
  if (await watch.hooks.isCancelled?.()) {
    await cancelQuietly(watch.jobId);
    throw new SpeechCancelled();
  }
  if (Date.now() > watch.deadline) {
    await cancelQuietly(watch.jobId);
    throw new SpeechFailure('TIMED_OUT', 'The transcription took longer than the time allowed.');
  }
  const job = await readJob(watch);
  if (job?.state === 'COMPLETED') return;
  if (job?.state === 'FAILED') throw new SpeechFailure(codeOfWhisper(job.error_code), job.error_message || 'The transcription failed.');
  if (job?.state === 'CANCELLED') throw new SpeechFailure('PROVIDER_UNAVAILABLE', 'The speech service stopped before finishing.');
  // Waiting in the queue is not time spent working, so it does not count against the limit.
  if (job?.state === 'QUEUED') watch.deadline += POLL_MS[watch.request.lane];
  if (job) await watch.hooks.onProgress?.(stageOf(job.state), job.progress);
  await wait(POLL_MS[watch.request.lane]);
  await follow(watch);
}

/** The configured time, or a minute per megabyte (what compressed speech weighs) for a recording longer than that. */
function allowance(timeoutMs: number, sizeBytes: number): number {
  return Math.max(timeoutMs, Math.round((sizeBytes / (1024 * 1024)) * 60_000));
}

function toTranscript(result: WhisperResult): ProviderTranscript {
  return {
    text: result.text,
    segments: result.segments.map((segment) => ({
      start_ms: segment.start_ms,
      end_ms: segment.end_ms,
      text: segment.text,
      speaker: segment.speaker ?? null,
      confidence: segment.confidence,
      words: segment.words,
    })),
    language: result.language,
    language_probability: result.language_probability,
    duration_ms: result.duration_ms,
    model: result.model,
    timed: true,
    diarization: result.diarization,
  };
}

export const localProvider: SpeechProvider = {
  key: 'LOCAL_WHISPER',
  label: 'Duncit Speech Intelligence',
  external: false,

  async unavailableReason() {
    return whisperMissing(await whisperConfig());
  },

  async transcribe(request, hooks = {}) {
    const config = await whisperConfig();
    const allowed = allowance(config.timeoutMs, request.sizeBytes);
    const job = await sendFile<WhisperJob>('/v1/jobs', request.filePath, request.sizeBytes, await optionsFor(request), config.timeoutMs);
    await follow({ jobId: job.id, request, hooks, deadline: Date.now() + allowed, failures: 0 });
    return toTranscript(await callWhisper<WhisperResult>(`/v1/jobs/${job.id}/result`, { timeoutMs: 60_000 }));
  },
};
