/**
 * A meeting's transcript is the transcripts of its recorded pieces laid end to
 * end, each moved to where its piece starts in the meeting. A speaker is shown
 * only when a person named one: the labels of two pieces were found apart and
 * are never claimed to be the same person.
 */
import { Types } from 'mongoose';
import { TranscriptModel, type LeanTranscript } from '@modules/ai/speech/transcript/transcript.model';
import { clock } from '@modules/ai/speech/transcript/transcript.formats';
import type { LeanNotetakerMeeting } from './notetaker.model';

export interface MeetingLine {
  start_ms: number;
  end_ms: number;
  speaker: string;
  text: string;
}

const named = (transcript: LeanTranscript, label: string | null | undefined): string => (label ? (transcript.speaker_names?.[label] ?? '') : '');

export async function meetingLines(meeting: Pick<LeanNotetakerMeeting, 'segments'>): Promise<MeetingLine[]> {
  const pieces = meeting.segments.filter((s) => s.status === 'DONE' && Types.ObjectId.isValid(s.transcript_id)).sort((a, b) => a.index - b.index);
  if (!pieces.length) return [];
  const transcripts = await TranscriptModel.find({ _id: { $in: pieces.map((p) => new Types.ObjectId(p.transcript_id)) } }).lean<LeanTranscript[]>();
  const byId = new Map(transcripts.map((t) => [String(t._id), t]));
  return pieces.flatMap((piece) => {
    const transcript = byId.get(piece.transcript_id);
    if (!transcript) return [];
    const lines = transcript.segments.length ? transcript.segments : [{ start_ms: 0, end_ms: transcript.duration_ms, text: transcript.text, speaker: null }];
    return lines
      .filter((line) => line.text.trim())
      .map((line) => ({ start_ms: piece.start_ms + line.start_ms, end_ms: piece.start_ms + line.end_ms, speaker: named(transcript, line.speaker), text: line.text.trim() }));
  });
}

export const stamp = (ms: number): string => clock(ms, '.').slice(0, 8);

/** Lines as the notes prompt and the exports read them: `[00:01:05] Name: words`. */
export const asText = (lines: readonly MeetingLine[]): string => lines.map((l) => `[${stamp(l.start_ms)}] ${l.speaker ? `${l.speaker}: ` : ''}${l.text}`).join('\n');

/** Lines that contain the search, any case; all of them for an empty search. */
export function searchLines(lines: readonly MeetingLine[], search: string | null | undefined): MeetingLine[] {
  const needle = (search ?? '').trim().toLowerCase();
  return needle ? lines.filter((l) => l.text.toLowerCase().includes(needle) || l.speaker.toLowerCase().includes(needle)) : [...lines];
}
