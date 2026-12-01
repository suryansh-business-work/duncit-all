import { displayFrom, userDisplayMap } from '@modules/access/user/user.display';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { effectiveVisibility } from '@modules/platform/upload/mediaStore';
import { isPrivateUploadFolder } from '@modules/platform/upload/uploadFolder';
import { signedPrivateUrl } from '@modules/platform/upload/privateMedia';
import { signedVpsPrivateUrl, vpsPrivateNameFromFileId } from '@modules/platform/upload/vpsMediaStore';
import type { AuthUser } from '@context';
import { logs } from '@observability/log';
import { analysisOf } from './analysis/speech.analysis';
import type { LeanAnalysis } from './analysis/analysis.model';
import type { LeanSpeechJob } from './job/transcriptionJob.model';
import { jobsPub } from './speech.dashboard';
import type { LeanTranscript } from './transcript/transcript.model';
import { transcriptOfJob } from './transcript/transcript.service';

/** Speech documents as the API answers them. */

const LINK_SECONDS = 600;

const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

async function nameOf(id: string): Promise<string> {
  return id ? displayFrom(await userDisplayMap([id]), id).name : '';
}

export async function transcriptPub(doc: LeanTranscript) {
  return {
    id: String(doc._id),
    job_id: String(doc.job_id),
    integration: doc.integration,
    source_id: doc.source_id,
    provider: doc.provider,
    model: doc.model,
    task: doc.task,
    language: doc.language,
    language_probability: doc.language_probability,
    duration_ms: doc.duration_ms,
    text: doc.text,
    segments: doc.segments.map((segment) => ({ ...segment, words: segment.words ?? [] })),
    timed: doc.timed,
    diarization: doc.diarization,
    speaker_names: Object.entries(doc.speaker_names ?? {}).map(([speaker, name]) => ({ speaker, name })),
    redacted: doc.redacted,
    edited: doc.edited,
    revision: doc.revision,
    edited_by_name: await nameOf(doc.edited_by),
    edited_at: iso(doc.edited_at),
    created_at: iso(doc.created_at),
  };
}

export async function analysisPub(doc: LeanAnalysis, revision: number) {
  const { metrics } = doc;
  const measured = metrics && 'words' in metrics;
  return {
    transcript_id: String(doc.transcript_id),
    status: doc.status,
    error: doc.error,
    model: doc.model,
    outdated: doc.transcript_revision !== revision,
    summary: doc.summary,
    key_points: doc.key_points,
    questions: doc.questions,
    unresolved_questions: doc.unresolved_questions,
    objections: doc.objections,
    requirements: doc.requirements,
    outcome: doc.outcome,
    commitments: doc.commitments,
    action_items: doc.action_items,
    next_communication: doc.next_communication,
    suggestions: doc.suggestions,
    criteria: doc.criteria,
    metrics: measured
      ? {
          ...metrics,
          filler_words: metrics.filler_words.map((row) => ({ text: row.word, count: row.count })),
          repeated_phrases: metrics.repeated_phrases.map((row) => ({ text: row.phrase, count: row.count })),
        }
      : null,
    score: doc.score,
    coverage: doc.coverage,
    reviewed_by_name: await nameOf(doc.reviewed_by),
    reviewed_at: iso(doc.reviewed_at),
    review_note: doc.review_note,
    updated_at: iso(doc.updated_at),
  };
}

/** A link that plays an upload for a few minutes. A feature's own recording is played by the feature. */
async function mediaLink(user: AuthUser, job: LeanSpeechJob): Promise<string | null> {
  if (job.media.kind !== 'UPLOAD') return null;
  const file = await MediaFileModel.findOne({ _id: job.media.value, status: 'ACTIVE' }).lean();
  // Payment evidence and bank proof are opened only by the screens that own them.
  if (!file || isPrivateUploadFolder(file.folder)) return null;
  if (effectiveVisibility(file.folder, file.visibility) === 'PUBLIC') return file.url;
  logs.server.info('speech', 'play', { user_id: user.id, job_id: String(job._id) });
  const name = vpsPrivateNameFromFileId(file.file_id);
  return name ? (await signedVpsPrivateUrl(name)).url : (await signedPrivateUrl(file.url, LINK_SECONDS)).url;
}

export async function resultPub(user: AuthUser, job: LeanSpeechJob) {
  const [transcript, [pub], media_url] = await Promise.all([transcriptOfJob(job), jobsPub([job]), mediaLink(user, job)]);
  const analysis = transcript ? await analysisOf(transcript._id) : null;
  return {
    job: pub,
    transcript: transcript ? await transcriptPub(transcript) : null,
    analysis: transcript && analysis ? await analysisPub(analysis, transcript.revision) : null,
    media_url,
  };
}
