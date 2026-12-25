/**
 * After the bot leaves: once every recorded piece is transcribed (or failed),
 * the notes are written and the meeting is COMPLETED. Audio is deleted as soon
 * as the retention allows (by default the moment it is transcribed), and whole
 * meetings with their transcripts go after the configured number of days.
 */
import { promises as fs } from 'node:fs';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { TranscriptModel } from '@modules/ai/speech/transcript/transcript.model';
import { vpsPrivateNameFromFileId, vpsPrivatePath } from '@modules/platform/upload/vpsMediaStore';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import type { NotetakerSettingsValues } from './notetakerSettings.model';
import { meetingLines } from './notetaker.transcript';
import { writeNotes } from './notetaker.notes';
import { event, updateWithEvent } from './notetaker.events';
import { planSafely } from './notetaker.delivery.plan';
import { shareOutcome } from './notetaker.duplicates';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Write (or write again) a meeting's notes from its transcript. */
export async function makeNotes(meeting: LeanNotetakerMeeting, by = 'system'): Promise<void> {
  await NotetakerMeetingModel.updateOne({ _id: meeting._id }, { $set: { notes_status: 'GENERATING', notes_error: '' } });
  const result = await writeNotes(meeting, await meetingLines(meeting));
  if (result.ok) {
    await updateWithEvent(meeting._id, { status: 'COMPLETED', notes: result.notes, notes_status: 'READY', notes_error: '' }, event('NOTES_READY', by));
    await planSafely({ ...meeting, notes: result.notes }, 'AFTER_NOTES');
  } else {
    await updateWithEvent(meeting._id, { status: 'COMPLETED', notes_status: 'FAILED', notes_error: result.message }, event('NOTES_FAILED', by, result.message));
  }
  await shareOutcome(meeting._id);
}

const settled = (meeting: LeanNotetakerMeeting) => meeting.segments.every((s) => s.status === 'DONE' || s.status === 'FAILED');

/** Meetings whose recording is over and fully transcribed get their notes. */
export async function finishProcessing(): Promise<number> {
  const processing = await NotetakerMeetingModel.find({ status: 'PROCESSING', shared_from: null }).lean<LeanNotetakerMeeting[]>();
  let done = 0;
  for (const meeting of processing.filter(settled)) {
    await makeNotes(meeting).catch((error: unknown) => logs.server.error('notetaker', 'notes', { error, meeting_id: String(meeting._id) }));
    done += 1;
  }
  return done;
}

async function removeFile(fileId: string): Promise<void> {
  const name = vpsPrivateNameFromFileId(fileId);
  const target = name ? vpsPrivatePath(name) : null;
  if (target) await fs.unlink(target).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
}

/** Delete a meeting's audio files (every piece, or only the transcribed ones). */
export async function deleteAudio(meeting: LeanNotetakerMeeting, onlySettled: boolean): Promise<number> {
  const pieces = meeting.segments.filter((s) => s.file_id && (!onlySettled || s.status === 'DONE' || s.status === 'FAILED'));
  for (const piece of pieces) await removeFile(piece.file_id);
  if (pieces.length) {
    const indexes = pieces.map((p) => p.index);
    await NotetakerMeetingModel.updateOne(
      { _id: meeting._id },
      { $set: { 'segments.$[s].file_id': '', 'segments.$[s].audio_deleted_at': new Date() } },
      { arrayFilters: [{ 's.index': { $in: indexes } }] }
    );
  }
  return pieces.length;
}

/** Delete a meeting completely: audio, transcripts and the row. */
export async function purgeMeeting(meeting: LeanNotetakerMeeting): Promise<void> {
  await deleteAudio(meeting, false);
  const ids = meeting.segments.map((s) => s.transcript_id).filter((id) => Types.ObjectId.isValid(id));
  if (ids.length) {
    // A meeting that shared this call still reads these transcripts.
    const shared = await NotetakerMeetingModel.find({ _id: { $ne: meeting._id }, 'segments.transcript_id': { $in: ids } }).distinct('segments.transcript_id');
    const own = ids.filter((id) => !shared.includes(id));
    await TranscriptModel.deleteMany({ _id: { $in: own.map((id) => new Types.ObjectId(id)) } });
  }
  await NotetakerMeetingModel.deleteOne({ _id: meeting._id });
}

/** Audio past its retention, and meetings past theirs. */
export async function applyRetention(settings: Pick<NotetakerSettingsValues, 'audio_retention_hours' | 'transcript_retention_days'>, now = Date.now()): Promise<{ audio: number; meetings: number }> {
  const audioBefore = new Date(now - settings.audio_retention_hours * HOUR_MS);
  const withAudio = await NotetakerMeetingModel.find({
    status: { $in: ['COMPLETED', 'FAILED', 'CANCELLED'] },
    // Counted from the end of the meeting: a later edit or a played recording does not keep audio longer.
    $or: [{ ended_at: { $lte: audioBefore } }, { ended_at: null, created_at: { $lte: audioBefore } }],
    'segments.file_id': { $gt: '' },
  }).lean<LeanNotetakerMeeting[]>();
  let audio = 0;
  for (const meeting of withAudio) audio += await deleteAudio(meeting, true);
  let meetings = 0;
  if (settings.transcript_retention_days > 0) {
    const old = await NotetakerMeetingModel.find({ created_at: { $lte: new Date(now - settings.transcript_retention_days * DAY_MS) }, status: { $in: ['COMPLETED', 'FAILED', 'CANCELLED'] } }).lean<
      LeanNotetakerMeeting[]
    >();
    for (const meeting of old) await purgeMeeting(meeting);
    meetings = old.length;
  }
  return { audio, meetings };
}
