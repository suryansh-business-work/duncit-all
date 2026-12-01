import { AnalysisModel } from '@modules/ai/speech/analysis/analysis.model';
import { SpeechJobModel } from '@modules/ai/speech/job/transcriptionJob.model';
import { ACTIVE_STATUSES, type SpeechLane } from '@modules/ai/speech/speech.constants';
import { inRange, type AnalyticsWindow } from './window';
import { named, perDay, tallyOf, whenTrue, type PeriodDayKey, type Tally } from './aggregates';

/**
 * What the Speech Intelligence analytics page reads: one row per recording
 * turned into text, and one per transcript AI read. Jobs are counted by when
 * they were asked for, as Tech > Speech Intelligence counts them. No
 * transcript, file name or recording is read.
 */

const BATCH: SpeechLane = 'BATCH';
const COMPLETED = { $eq: ['$status', 'COMPLETED'] };
const FAILED = { $eq: ['$status', 'FAILED'] };
/** A cached answer read no audio, so its minutes are not work done. */
const HEARD = { $and: [COMPLETED, { $ne: ['$from_cache', true] }] };
/** Only a queued recording waits: a voice message is transcribed while the person holds on. */
const WAITED = { $and: [{ $eq: ['$lane', BATCH] }, { $ne: [{ $ifNull: ['$started_at', null] }, null] }] };

export interface SpeechWork {
  jobs: number;
  completed: number;
  failed: number;
  audio_ms: number;
  processing_ms: number;
}

const WORK = {
  jobs: { $sum: 1 },
  completed: whenTrue(COMPLETED),
  failed: whenTrue(FAILED),
  audio_ms: whenTrue(HEARD, '$duration_ms'),
  processing_ms: whenTrue(HEARD, '$processing_ms'),
};

export interface SpeechDay extends SpeechWork {
  _id: PeriodDayKey;
  cancelled: number;
  cached: number;
  wait_ms: number;
  waited: number;
}

const loadDays = (window: AnalyticsWindow) =>
  SpeechJobModel.aggregate<SpeechDay>(
    perDay('created_at', window, {
      ...WORK,
      cancelled: whenTrue({ $eq: ['$status', 'CANCELLED'] }),
      cached: whenTrue({ $eq: ['$from_cache', true] }),
      wait_ms: whenTrue(WAITED, '$queue_ms'),
      waited: whenTrue(WAITED),
    })
  );

export interface FeatureRow extends SpeechWork {
  _id: string;
}

interface SpeechMix {
  statuses: Tally[];
  providers: Tally[];
  languages: Tally[];
  errors: Tally[];
  portals: Tally[];
  features: FeatureRow[];
}

/** The period's jobs by state, engine, language and console, why they failed, and the features they were for. */
async function loadMix(window: AnalyticsWindow): Promise<SpeechMix> {
  const [mix] = await SpeechJobModel.aggregate<SpeechMix>([
    { $match: { created_at: inRange(window.from, window.to) } },
    {
      $facet: {
        statuses: [tallyOf('$status')],
        providers: [tallyOf(named('$provider'))],
        languages: [{ $match: { status: 'COMPLETED' } }, tallyOf(named('$detected_language'))],
        errors: [{ $match: { status: 'FAILED' } }, tallyOf(named('$error_code'))],
        portals: [tallyOf(named('$portal'))],
        features: [{ $group: { _id: '$integration', ...WORK } }],
      },
    },
  ]);
  return mix;
}

export interface AnalysisDay {
  _id: PeriodDayKey;
  ready: number;
  failed: number;
}

/** Transcripts by when AI first read them. */
const loadAnalyses = (window: AnalyticsWindow) =>
  AnalysisModel.aggregate<AnalysisDay>(
    perDay('created_at', window, { ready: whenTrue({ $eq: ['$status', 'READY'] }), failed: whenTrue(FAILED) })
  );

/** Recordings waiting for an engine or being worked on now. */
const countActive = () => SpeechJobModel.countDocuments({ status: { $in: [...ACTIVE_STATUSES] } });

export async function loadSpeech(window: AnalyticsWindow) {
  const [days, mix, analyses, active] = await Promise.all([
    loadDays(window),
    loadMix(window),
    loadAnalyses(window),
    countActive(),
  ]);
  return { days, mix, analyses, active };
}

export type SpeechData = Awaited<ReturnType<typeof loadSpeech>>;
