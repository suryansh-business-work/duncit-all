import { GraphQLError } from 'graphql';
import { isObjectIdOrHexString } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import { speechIntegration } from '../integration/speech.integrations';
import { viewOf } from '../job/speech.run';
import { jobById } from '../job/speech.jobs';
import type { LeanSpeechJob } from '../job/transcriptionJob.model';
import { SPEECH_LIMITS, type ExportFormat } from '../speech.constants';
import { exportTranscript } from './transcript.formats';
import { TranscriptModel, type LeanTranscript } from './transcript.model';
import { deleteTranscripts } from './transcript.retention';

/** Reading, correcting, exporting and deleting transcripts, each behind the owner's own rule. */

const notFound = () => new GraphQLError('That transcript does not exist.', { extensions: { code: 'NOT_FOUND' } });

/**
 * Who may read a job's words: whoever asked for it, a Super Admin, and whoever
 * its feature says. Running the service is not a reason to read private calls.
 */
export async function canReadJob(user: AuthUser, job: LeanSpeechJob): Promise<boolean> {
  const integration = speechIntegration(job.integration);
  const overseen = hasRole(user, ['SUPER_ADMIN']) && !integration?.participants_only;
  if (overseen || (job.requested_by !== '' && job.requested_by === user.id)) return true;
  if (!integration) return false;
  if (integration.canRead) return integration.canRead(user, viewOf(job));
  return hasRole(user, integration.read_roles);
}

/** The job, or the same "not found" a missing one answers: a refusal would say it exists. */
export async function readableJob(user: AuthUser, jobId: string): Promise<LeanSpeechJob> {
  const job = await jobById(jobId);
  if (!job || !(await canReadJob(user, job))) throw notFound();
  return job;
}

export async function transcriptOfJob(job: LeanSpeechJob): Promise<LeanTranscript | null> {
  return job.transcript_id ? TranscriptModel.findById(job.transcript_id).lean<LeanTranscript>() : null;
}

export async function readableTranscript(user: AuthUser, id: string): Promise<{ job: LeanSpeechJob; transcript: LeanTranscript }> {
  const transcript = isObjectIdOrHexString(id) ? await TranscriptModel.findById(id).lean<LeanTranscript>() : null;
  if (!transcript) throw notFound();
  return { transcript, job: await readableJob(user, String(transcript.job_id)) };
}

const segmentEdit = z.object({
  start_ms: z.number().int().min(0),
  end_ms: z.number().int().min(0),
  text: z.string().trim().min(1, 'A line cannot be empty').max(SPEECH_LIMITS.maxSegmentChars),
  speaker: z.string().trim().max(40).nullish(),
});

export const editSchema = z
  .object({
    segments: z.array(segmentEdit).min(1, 'A transcript needs at least one line').max(SPEECH_LIMITS.maxEditSegments),
    speaker_names: z.array(z.object({ speaker: z.string().trim().min(1).max(40), name: z.string().trim().max(80) })).max(20).default([]),
    revision: z.number().int().min(0),
  })
  .refine(({ segments }) => segments.every((line) => line.end_ms >= line.start_ms), { error: 'A line cannot end before it starts' });

export type TranscriptEdit = z.input<typeof editSchema>;

/** A line keeps its words only while its text is what they spell. */
function corrected(previous: LeanTranscript, edit: z.output<typeof editSchema>) {
  const before = new Map(previous.segments.map((segment) => [`${segment.start_ms}:${segment.end_ms}:${segment.text}`, segment]));
  return edit.segments.map((line) => {
    const same = before.get(`${line.start_ms}:${line.end_ms}:${line.text}`);
    return { start_ms: line.start_ms, end_ms: line.end_ms, text: line.text, speaker: line.speaker || null, confidence: same?.confidence ?? null, words: same?.words ?? [] };
  });
}

/** Save a correction on top of `revision`: one made on an older copy is refused, never merged blindly. */
export async function editTranscript(user: AuthUser, id: string, input: unknown): Promise<LeanTranscript> {
  const { transcript } = await readableTranscript(user, id);
  const edit = await validate(editSchema, input);
  const segments = corrected(transcript, edit);
  const saved = await TranscriptModel.findOneAndUpdate(
    { _id: transcript._id, revision: edit.revision },
    {
      $set: {
        segments,
        text: segments.map((segment) => segment.text).join(' '),
        speaker_names: Object.fromEntries(edit.speaker_names.filter((entry) => entry.name).map((entry) => [entry.speaker, entry.name])),
        edited: true,
        edited_by: user.id,
        edited_at: new Date(),
      },
      $inc: { revision: 1 },
    },
    { new: true }
  ).lean<LeanTranscript>();
  if (!saved) throw new GraphQLError('This transcript was changed by someone else. Reload to see the latest version.', { extensions: { code: 'CONFLICT' } });
  return saved;
}

export async function exportedTranscript(user: AuthUser, id: string, format: ExportFormat) {
  const { transcript, job } = await readableTranscript(user, id);
  const written = exportTranscript(transcript, format);
  const base = (job.file_name || 'transcript').replace(/\.[^.]*$/, '') || 'transcript';
  return { file_name: `${base}.${written.extension}`, mime_type: written.mime_type, content: written.content };
}

/** Delete the words for good. The person who asked for them, or a Super Admin. */
export async function deleteTranscript(user: AuthUser, id: string): Promise<boolean> {
  const { transcript, job } = await readableTranscript(user, id);
  if (job.requested_by !== user.id && !hasRole(user, ['SUPER_ADMIN'])) {
    throw new GraphQLError('Only the person who asked for this transcript can delete it.', { extensions: { code: 'FORBIDDEN' } });
  }
  return (await deleteTranscripts([transcript._id])) > 0;
}
