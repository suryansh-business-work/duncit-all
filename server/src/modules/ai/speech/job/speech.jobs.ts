import { createHash } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { isObjectIdOrHexString } from 'mongoose';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { speechIntegration, type SpeechIntegration } from '../integration/speech.integrations';
import { providersFor } from '../provider/provider.registry';
import { whisperConfig } from '../provider/whisper.config';
import { effectiveIntegration, speechSettingsService } from '../settings/speechSettings.service';
import { AUTO_LANGUAGE, HINGLISH, MIXED_LANGUAGE, SPEECH_PRIORITIES, WHISPER_MODELS, type SpeechPriority } from '../speech.constants';
import type { SpeechMediaRef } from '../speech.types';
import { TranscriptModel } from '../transcript/transcript.model';
import { kickSpeechWorker } from './speech.kick';
import { SpeechJobModel, type LeanSpeechJob, type SpeechJobOptions } from './transcriptionJob.model';

/** Asking for a transcription, and what may be done with one that was asked for. */

export interface EnqueueInput {
  integration: string;
  source_id: string;
  media: SpeechMediaRef;
  requested_by: string;
  file_name?: string;
  mime_type?: string;
  options?: Partial<SpeechJobOptions>;
  priority?: SpeechPriority;
  /** Do it again even though it was done before (a corrected recording, a better model). */
  force?: boolean;
}

const refuse = (code: string, message: string) => new GraphQLError(message, { extensions: { code } });

const LANGUAGE = /^[a-z]{2,3}$/;

export function assertLanguage(language: string): string {
  const value = language.trim().toLowerCase();
  if (value === AUTO_LANGUAGE || value === HINGLISH || value === MIXED_LANGUAGE || LANGUAGE.test(value)) return value;
  throw refuse('BAD_USER_INPUT', 'language must be auto, mixed, hinglish or a language code such as hi or en.');
}

export function assertModel(model: string): string {
  const value = model.trim();
  if (value === '' || (WHISPER_MODELS as readonly string[]).includes(value)) return value;
  throw refuse('BAD_USER_INPUT', `model must be one of ${WHISPER_MODELS.join(', ')}.`);
}

/** The request's options with the configured defaults under them. */
async function resolveOptions(input: EnqueueInput): Promise<SpeechJobOptions> {
  const [config, settings] = await Promise.all([whisperConfig(), speechSettingsService.get()]);
  const given = input.options ?? {};
  return {
    task: given.task ?? 'TRANSCRIBE',
    language: assertLanguage(given.language || config.defaultLanguage),
    model: assertModel(given.model ?? ''),
    word_timestamps: given.word_timestamps ?? config.engine.word_timestamps === true,
    diarize: given.diarize ?? config.engine.diarization_enabled === true,
    denoise: given.denoise ?? settings.engine.denoise,
    analyze: given.analyze ?? effectiveIntegration(settings, input.integration).analyze,
  };
}

/** What decides the words: two requests that share it want the same transcript of the same bytes. */
export function optionsKey(options: SpeechJobOptions): string {
  const { task, language, model, word_timestamps, diarize, denoise } = options;
  return [task, language, model || 'default', word_timestamps, diarize, denoise].join('|');
}

export function requestKey(input: Pick<EnqueueInput, 'integration' | 'source_id' | 'media'>, options: SpeechJobOptions): string {
  return createHash('sha256').update([input.integration, input.source_id, input.media.kind, input.media.value, optionsKey(options)].join('\n')).digest('hex');
}

/** The integration, refused in words when it is unknown, switched off or has nobody to do the work. */
export async function usableIntegration(key: string): Promise<SpeechIntegration> {
  const integration = speechIntegration(key);
  if (!integration) throw refuse('NOT_FOUND', 'Unknown transcription integration.');
  const settings = await speechSettingsService.get();
  if (!effectiveIntegration(settings, key).enabled) throw refuse('INTEGRATION_OFF', 'Transcription is switched off for this feature in Tech › Speech Intelligence.');
  if ((await providersFor(integration, settings)).length === 0) throw refuse('NO_PROVIDER', 'No speech-to-text provider is available. Check Tech › Speech Intelligence.');
  return integration;
}

/** A request already made: the one still running, or a finished one whose transcript is still there. */
async function earlier(key: string): Promise<LeanSpeechJob | null> {
  const job = await SpeechJobModel.findOne({ request_key: key, status: { $nin: ['FAILED', 'CANCELLED'] } }).sort({ created_at: -1 }).lean<LeanSpeechJob>();
  if (job?.status !== 'COMPLETED') return job;
  return (await TranscriptModel.exists({ _id: job.transcript_id })) ? job : null;
}

async function assertRoom(): Promise<void> {
  const [{ maxQueue }, waiting] = await Promise.all([whisperConfig(), SpeechJobModel.countDocuments({ status: 'QUEUED' })]);
  if (waiting >= maxQueue) throw refuse('QUEUE_FULL', 'Too many recordings are waiting to be transcribed. Try again later.');
}

export async function enqueueTranscription(input: EnqueueInput): Promise<LeanSpeechJob> {
  const integration = await usableIntegration(input.integration);
  const options = await resolveOptions(input);
  const key = requestKey(input, options);
  const already = input.force ? await SpeechJobModel.findOne({ request_key: key, active: true }).lean<LeanSpeechJob>() : await earlier(key);
  if (already) return already;
  await assertRoom();
  try {
    const created = await SpeechJobModel.create({
      integration: integration.key,
      portal: integration.portal,
      source_id: input.source_id,
      media: input.media,
      options,
      request_key: key,
      lane: integration.lane,
      priority: SPEECH_PRIORITIES[input.priority ?? 'NORMAL'],
      file_name: (input.file_name ?? '').slice(0, 255),
      mime_type: input.mime_type ?? '',
      requested_by: input.requested_by,
    });
    kickSpeechWorker();
    return created.toObject() as unknown as LeanSpeechJob;
  } catch (error) {
    // The same request arrived twice at once: the index let one in.
    const winner = isDuplicateKeyError(error) ? await SpeechJobModel.findOne({ request_key: key, active: true }).lean<LeanSpeechJob>() : null;
    if (winner) return winner;
    throw error;
  }
}

export async function jobById(id: string): Promise<LeanSpeechJob | null> {
  return isObjectIdOrHexString(id) ? SpeechJobModel.findById(id).lean<LeanSpeechJob>() : null;
}

/** The latest job of one source (a call, a file): what its screen shows. */
export async function latestJobFor(integration: string, sourceId: string): Promise<LeanSpeechJob | null> {
  return SpeechJobModel.findOne({ integration, source_id: sourceId }).sort({ created_at: -1 }).lean<LeanSpeechJob>();
}

/** Stop a job. One that is waiting ends at once; one that is running is told, and ends at its next step. */
export async function cancelTranscription(id: string): Promise<LeanSpeechJob> {
  const now = new Date();
  const waiting = await SpeechJobModel.findOneAndUpdate(
    { _id: id, status: 'QUEUED' },
    { $set: { status: 'CANCELLED', active: false, cancel_requested: true, completed_at: now, delivered: true, lease_until: null } },
    { new: true }
  ).lean<LeanSpeechJob>();
  if (waiting) return waiting;
  const running = await SpeechJobModel.findOneAndUpdate({ _id: id, active: true }, { $set: { cancel_requested: true } }, { new: true }).lean<LeanSpeechJob>();
  if (!running) throw refuse('BAD_USER_INPUT', 'That transcription has already finished.');
  return running;
}

/** Run a failed or cancelled job again, as a fresh start of the same row. */
export async function retryTranscription(id: string): Promise<LeanSpeechJob> {
  const job = await jobById(id);
  if (!job) throw refuse('NOT_FOUND', 'That transcription does not exist.');
  if (job.status !== 'FAILED' && job.status !== 'CANCELLED') throw refuse('BAD_USER_INPUT', 'Only a failed or cancelled transcription can be run again.');
  await usableIntegration(job.integration);
  await assertRoom();
  try {
    const again = await SpeechJobModel.findOneAndUpdate(
      { _id: id, active: false },
      {
        $set: { status: 'QUEUED', active: true, progress: 0, attempts: 0, error_code: '', error_message: '', cancel_requested: false, delivered: false, delivery_attempts: 0, next_run_at: new Date(), started_at: null, completed_at: null },
      },
      { new: true }
    ).lean<LeanSpeechJob>();
    if (again) kickSpeechWorker();
    return again ?? job;
  } catch (error) {
    if (isDuplicateKeyError(error)) throw refuse('CONFLICT', 'The same recording is already being transcribed.');
    throw error;
  }
}
