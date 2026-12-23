/** Meetings as the engine stores them, for the Notetaker's integration tests. */
import { Types } from 'mongoose';
import { NotetakerMeetingModel, type LeanNotetakerMeeting, type NotetakerSegment } from '../notetaker.model';

export const OWNER = new Types.ObjectId('64b0000000000000000000aa');

export async function createMeeting(over: Record<string, unknown> = {}): Promise<LeanNotetakerMeeting> {
  const doc = await NotetakerMeetingModel.create({
    source: 'AI',
    title: 'Weekly sync',
    meeting_url: 'https://meet.google.com/abc-defg-hij',
    bot_name: 'Duncit AI Note Taker',
    owner_id: OWNER,
    owner_name: 'Ravi',
    ...over,
  });
  return doc.toObject() as LeanNotetakerMeeting;
}

export const piece = (index: number, over: Partial<NotetakerSegment> = {}): NotetakerSegment => ({
  index,
  start_ms: index * 300_000,
  seconds: 300,
  file_id: '',
  status: 'DONE',
  transcript_id: '',
  error: '',
  audio_deleted_at: null,
  ...over,
});

export const reloadMeeting = async (id: Types.ObjectId): Promise<LeanNotetakerMeeting> => {
  const found = await NotetakerMeetingModel.findById(id).lean<LeanNotetakerMeeting>();
  if (!found) throw new Error('meeting is gone');
  return found;
};
