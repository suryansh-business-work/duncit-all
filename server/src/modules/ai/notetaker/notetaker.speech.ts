/**
 * How a meeting's audio reaches Duncit Speech Intelligence: every recorded piece
 * is kept in the server's PRIVATE store (never served by nginx) and transcribed
 * on its own as soon as it arrives, so a long meeting is mostly transcribed by
 * the time it ends. When the last piece is done the notes are written.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { registerSpeechIntegration, type CompletedTranscript, type SpeechJobView } from '@modules/ai/speech/integration/speech.integrations';
import { enqueueTranscription } from '@modules/ai/speech/job/speech.jobs';
import { VPS_PRIVATE_FILE_ID_PREFIX, vpsPrivateRoot } from '@modules/platform/upload/vpsMediaStore';
import type { AuthUser } from '@context';
import { NOTETAKER_ADMIN_ROLES, NOTETAKER_SOURCES, NOTETAKER_SPEECH, SOURCE_ROLES } from './notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import { readableMeeting } from './notetaker.access';

/** `<meeting id>:<piece index>`: the speech job's source id. */
export const segmentSourceId = (meetingId: string, index: number): string => `${meetingId}:${index}`;

export function parseSourceId(sourceId: string): { meetingId: string; index: number } | null {
  const match = /^([a-f0-9]{24}):(\d{1,5})$/.exec(sourceId);
  return match ? { meetingId: match[1], index: Number(match[2]) } : null;
}

export const segmentFileName = (meetingId: string, index: number): string => `notetaker-${meetingId}-${String(index).padStart(4, '0')}.wav`;

/** Keep one piece privately and ask for its transcript. Returns the stored file id. */
export async function storeAndTranscribe(meeting: LeanNotetakerMeeting, index: number, audio: Buffer): Promise<string> {
  const name = segmentFileName(String(meeting._id), index);
  // The name is built from an ObjectId and a number: it cannot leave the directory.
  await fs.mkdir(vpsPrivateRoot(), { recursive: true });
  const target = path.join(vpsPrivateRoot(), name);
  await fs.writeFile(target, audio);
  const fileId = `${VPS_PRIVATE_FILE_ID_PREFIX}${name}`;
  await enqueueTranscription({
    integration: NOTETAKER_SPEECH,
    source_id: segmentSourceId(String(meeting._id), index),
    media: { kind: 'PRIVATE_FILE', value: fileId },
    requested_by: String(meeting.owner_id),
    file_name: name,
    mime_type: 'audio/wav',
    options: { language: meeting.language },
  });
  return fileId;
}

async function setSegment(sourceId: string, set: Record<string, unknown>): Promise<void> {
  const parsed = parseSourceId(sourceId);
  if (!parsed) return;
  const fields = Object.fromEntries(Object.entries(set).map(([key, value]) => [`segments.$.${key}`, value]));
  await NotetakerMeetingModel.updateOne({ _id: new Types.ObjectId(parsed.meetingId), 'segments.index': parsed.index }, { $set: fields });
}

export async function onSegmentCompleted(job: SpeechJobView, transcript: CompletedTranscript): Promise<void> {
  await setSegment(job.source_id, { status: 'DONE', transcript_id: transcript.transcript_id, error: '' });
}

export async function onSegmentFailed(job: SpeechJobView, message: string): Promise<void> {
  await setSegment(job.source_id, { status: 'FAILED', error: message });
}

/** A transcript of a meeting piece is read by whoever may read the meeting. */
export async function canReadSegment(user: AuthUser, job: SpeechJobView): Promise<boolean> {
  const parsed = parseSourceId(job.source_id);
  if (!parsed) return false;
  try {
    await readableMeeting(user, parsed.meetingId);
    return true;
  } catch (error) {
    const code = error instanceof GraphQLError ? error.extensions.code : null;
    if (code === 'NOT_FOUND' || code === 'FORBIDDEN') return false;
    throw error;
  }
}

registerSpeechIntegration({
  key: NOTETAKER_SPEECH,
  portal: 'ai',
  label: 'Meeting Notetaker',
  description: 'Google Meet meetings the Duncit note taker recorded for the AI, CRM, Onboarding and Employee consoles.',
  default_enabled: true,
  lane: 'BATCH',
  legacy_provider: null,
  ephemeral: false,
  read_roles: [...new Set([...NOTETAKER_ADMIN_ROLES, ...NOTETAKER_SOURCES.flatMap((source) => SOURCE_ROLES[source].use)])],
  canRead: canReadSegment,
  onCompleted: onSegmentCompleted,
  onFailed: onSegmentFailed,
});
