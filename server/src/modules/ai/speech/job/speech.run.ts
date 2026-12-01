import { logs } from '@observability/log';
import { analyzeTranscript } from '../analysis/speech.analysis';
import { speechIntegration, type CompletedTranscript, type SpeechIntegration, type SpeechJobView } from '../integration/speech.integrations';
import { removeSpooled, spoolMedia, type SpooledMedia } from '../media/speech.media';
import { providersFor } from '../provider/provider.registry';
import { whisperConfig } from '../provider/whisper.config';
import { effectiveIntegration, speechSettingsService } from '../settings/speechSettings.service';
import { RETRYABLE_CODES, type SpeechProviderKey } from '../speech.constants';
import { SpeechCancelled, SpeechFailure, type ProviderHooks, type ProviderTranscript, type SpeechProvider, type TranscribeRequest } from '../speech.types';
import { TranscriptModel, type LeanTranscript } from '../transcript/transcript.model';
import { redactTranscript } from '../transcript/transcript.redact';
import { optionsKey } from './speech.jobs';
import { SpeechJobModel, type LeanSpeechJob, type SpeechJobFields } from './transcriptionJob.model';

/** One job, from the recording to the owner holding its transcript. */

/** Long enough for the slowest step between two progress reports. */
export const LEASE_MS = 10 * 60_000;
export const MAX_DELIVERIES = 5;
const BACKOFF_MS = 30_000;
const BACKOFF_MAX_MS = 30 * 60_000;

export const backoffMs = (attempts: number): number => Math.min(BACKOFF_MAX_MS, BACKOFF_MS * 2 ** Math.max(0, attempts - 1));

const leaseUntil = () => new Date(Date.now() + LEASE_MS);

async function patch(job: LeanSpeechJob, set: Partial<SpeechJobFields>): Promise<void> {
  await SpeechJobModel.updateOne({ _id: job._id }, { $set: { ...set, lease_until: leaseUntil() } });
}

export const viewOf = (job: LeanSpeechJob): SpeechJobView => ({
  id: String(job._id),
  integration: job.integration,
  source_id: job.source_id,
  requested_by: job.requested_by,
  media: job.media,
  file_name: job.file_name,
});

const completedOf = (transcript: LeanTranscript): CompletedTranscript => ({
  transcript_id: String(transcript._id),
  text: transcript.text,
  language: transcript.language,
  duration_ms: transcript.duration_ms,
  provider: transcript.provider,
  model: transcript.model,
});

/** Progress is written as it comes, which also renews the lease; the same read says whether to stop. */
function hooksFor(job: LeanSpeechJob): ProviderHooks {
  return {
    onProgress: async (stage, percent) => {
      await patch(job, { status: stage, progress: Math.min(99, Math.max(0, Math.round(percent))) });
    },
    isCancelled: async () => (await SpeechJobModel.exists({ _id: job._id, cancel_requested: true })) !== null,
  };
}

/** The same bytes, already transcribed the same way, masked as the settings ask and never corrected. */
async function cached(job: LeanSpeechJob, media: SpooledMedia): Promise<LeanTranscript | null> {
  const { redact_sensitive: redacted } = await speechSettingsService.get();
  return TranscriptModel.findOne({ checksum: media.checksum, options_key: optionsKey(job.options), redacted, edited: false, text: { $ne: '' } })
    .sort({ created_at: -1 })
    .lean<LeanTranscript>();
}

interface Heard {
  transcript: ProviderTranscript;
  provider: SpeechProviderKey;
}

const requestOf = (job: LeanSpeechJob, media: SpooledMedia): TranscribeRequest => ({
  filePath: media.path,
  fileName: job.file_name || media.fileName,
  mimeType: job.mime_type || media.mimeType,
  sizeBytes: media.sizeBytes,
  language: job.options.language,
  task: job.options.task,
  lane: job.lane,
  model: job.options.model,
  wordTimestamps: job.options.word_timestamps,
  diarize: job.options.diarize,
  denoise: job.options.denoise,
  prompt: '',
  clientJobId: `${String(job._id)}:${job.attempts}`,
});

/** Try each provider in turn. Only a failure another provider could cure moves on to it. */
export async function hear(providers: readonly SpeechProvider[], request: TranscribeRequest, hooks: ProviderHooks): Promise<Heard> {
  const [provider, ...rest] = providers;
  if (!provider) throw new SpeechFailure('NO_PROVIDER', 'No speech-to-text provider is available.');
  try {
    const transcript = await provider.transcribe(request, hooks);
    if (!transcript.text.trim()) throw new SpeechFailure('NOTHING_HEARD', 'Nothing could be heard in the recording.');
    return { transcript, provider: provider.key };
  } catch (error) {
    const curable = error instanceof SpeechFailure && (error.code === 'PROVIDER_UNAVAILABLE' || error.code === 'TIMED_OUT');
    if (!curable || rest.length === 0) throw error;
    logs.server.warn('speech', 'fallback', { from: provider.key, to: rest[0].key, code: error.code });
    return hear(rest, request, hooks);
  }
}

async function transcribe(job: LeanSpeechJob, integration: SpeechIntegration, media: SpooledMedia): Promise<Heard> {
  const settings = await speechSettingsService.get();
  if (!effectiveIntegration(settings, integration.key).enabled) throw new SpeechFailure('INTEGRATION_OFF', 'Transcription is switched off for this feature.');
  const heard = await hear(await providersFor(integration, settings), requestOf(job, media), hooksFor(job));
  return settings.redact_sensitive ? { ...heard, transcript: redactTranscript(heard.transcript) } : heard;
}

type TranscriptValues = Pick<LeanTranscript, 'provider' | 'model' | 'language' | 'language_probability' | 'duration_ms' | 'text' | 'segments' | 'timed' | 'diarization' | 'redacted'>;

const valuesOfHeard = async ({ transcript, provider }: Heard): Promise<TranscriptValues> => ({
  provider,
  model: transcript.model,
  language: transcript.language,
  language_probability: transcript.language_probability,
  duration_ms: transcript.duration_ms,
  text: transcript.text,
  segments: transcript.segments,
  timed: transcript.timed,
  diarization: transcript.diarization,
  redacted: (await speechSettingsService.get()).redact_sensitive,
});

const valuesOfCached = (found: LeanTranscript): TranscriptValues => ({
  provider: found.provider,
  model: found.model,
  language: found.language,
  language_probability: found.language_probability,
  duration_ms: found.duration_ms,
  text: found.text,
  segments: found.segments,
  timed: found.timed,
  diarization: found.diarization,
  redacted: found.redacted,
});

/** One transcript per job, written once however often the step is repeated. */
async function keep(job: LeanSpeechJob, media: SpooledMedia, values: TranscriptValues): Promise<LeanTranscript> {
  const saved = await TranscriptModel.findOneAndUpdate(
    { job_id: job._id },
    { $set: { ...values, integration: job.integration, source_id: job.source_id, checksum: media.checksum, options_key: optionsKey(job.options), task: job.options.task } },
    { new: true, upsert: true }
  ).lean<LeanTranscript>();
  if (!saved) throw new SpeechFailure('INTERNAL', 'The transcript could not be saved.');
  return saved;
}

/** The AI reading. It never fails the transcription: the words are there either way. */
async function analyze(job: LeanSpeechJob, transcript: LeanTranscript): Promise<void> {
  if (!job.options.analyze) return;
  await patch(job, { status: 'ANALYZING', progress: 99 });
  try {
    const analysis = await analyzeTranscript(transcript, { requestedBy: job.requested_by });
    await SpeechJobModel.updateOne({ _id: job._id }, { $set: { analysis_id: analysis._id } });
  } catch (error) {
    logs.server.warn('speech', 'analyze', { error, job_id: String(job._id) });
  }
}

async function complete(job: LeanSpeechJob, transcript: LeanTranscript, fromCache: boolean, startedAt: number): Promise<void> {
  await SpeechJobModel.updateOne(
    { _id: job._id },
    {
      $set: {
        status: 'COMPLETED',
        active: false,
        progress: 100,
        provider: transcript.provider,
        model: transcript.model,
        detected_language: transcript.language,
        duration_ms: transcript.duration_ms,
        diarization: transcript.diarization,
        processing_ms: Date.now() - startedAt,
        transcript_id: transcript._id,
        from_cache: fromCache,
        error_code: '',
        error_message: '',
        completed_at: new Date(),
        lease_until: null,
      },
    }
  );
}

async function settle(job: LeanSpeechJob, error: unknown): Promise<void> {
  if (error instanceof SpeechCancelled) {
    await SpeechJobModel.updateOne({ _id: job._id }, { $set: { status: 'CANCELLED', active: false, delivered: true, completed_at: new Date(), lease_until: null } });
    return;
  }
  const failure = error instanceof SpeechFailure ? error : new SpeechFailure('INTERNAL', 'The transcription failed unexpectedly.');
  if (!(error instanceof SpeechFailure)) logs.server.error('speech', 'run', { error, job_id: String(job._id) });
  const { maxRetries } = await whisperConfig();
  const again = RETRYABLE_CODES.has(failure.code) && (job.attempts <= maxRetries || failure.code === 'QUEUE_FULL');
  const base = { error_code: failure.code, error_message: failure.message.slice(0, 500), lease_until: null, progress: 0 };
  // A full engine is not this recording's fault, so it does not use up a try.
  const attempts = failure.code === 'QUEUE_FULL' ? Math.max(0, job.attempts - 1) : job.attempts;
  const set = again
    ? { ...base, status: 'QUEUED' as const, attempts, next_run_at: new Date(Date.now() + backoffMs(job.attempts)) }
    : { ...base, status: 'FAILED' as const, active: false, completed_at: new Date() };
  await SpeechJobModel.updateOne({ _id: job._id }, { $set: set });
}

async function work(job: LeanSpeechJob, integration: SpeechIntegration, startedAt: number): Promise<void> {
  const { maxFileBytes } = await whisperConfig();
  const media = await spoolMedia(job.media, maxFileBytes);
  try {
    await patch(job, { checksum: media.checksum, size_bytes: media.sizeBytes, file_name: job.file_name || media.fileName, mime_type: job.mime_type || media.mimeType });
    const found = await cached(job, media);
    const values = found ? valuesOfCached(found) : await valuesOfHeard(await transcribe(job, integration, media));
    const transcript = await keep(job, media, values);
    await analyze(job, transcript);
    await complete(job, transcript, found !== null, startedAt);
  } finally {
    await removeSpooled(media.path);
  }
}

/** Hand the outcome to the owner. A throw leaves it for the sweep, up to MAX_DELIVERIES. */
export async function deliver(jobId: unknown): Promise<void> {
  const job = await SpeechJobModel.findById(jobId).lean<LeanSpeechJob>();
  if (!job || job.delivered || job.active || job.status === 'CANCELLED') return;
  const integration = speechIntegration(job.integration);
  try {
    if (job.status === 'COMPLETED') {
      const transcript = await TranscriptModel.findById(job.transcript_id).lean<LeanTranscript>();
      if (transcript) await integration?.onCompleted?.(viewOf(job), completedOf(transcript));
      if (transcript && integration?.ephemeral) await forgetWords(transcript);
    } else {
      await integration?.onFailed?.(viewOf(job), job.error_message);
    }
    await SpeechJobModel.updateOne({ _id: job._id }, { $set: { delivered: true } });
  } catch (error) {
    logs.server.error('speech', 'deliver', { error, job_id: String(job._id), integration: job.integration });
    await SpeechJobModel.updateOne({ _id: job._id }, { $inc: { delivery_attempts: 1 } });
  }
}

/** A feature that keeps the words itself leaves none here. */
async function forgetWords(transcript: LeanTranscript): Promise<void> {
  await TranscriptModel.deleteOne({ _id: transcript._id });
}

/** Run one claimed job. Never throws: the outcome is on the row. */
export async function runSpeechJob(job: LeanSpeechJob): Promise<void> {
  const startedAt = Date.now();
  const integration = speechIntegration(job.integration);
  try {
    if (!integration) throw new SpeechFailure('INTEGRATION_OFF', 'That integration no longer exists.');
    await work(job, integration, startedAt);
  } catch (error) {
    await settle(job, error);
  }
  await deliver(job._id);
}
