import type { Types } from 'mongoose';
import { NotetakerMeetingModel, type NotetakerEvent } from './notetaker.model';

const MAX_NOTE = 500;

export const event = (action: string, by: string, note = ''): NotetakerEvent => ({ at: new Date(), action, by, note: note.slice(0, MAX_NOTE) });

/** Change a meeting and add the line its Activity tab shows, in one write. */
export async function updateWithEvent(id: Types.ObjectId | string, set: Record<string, unknown>, entry: NotetakerEvent): Promise<void> {
  await NotetakerMeetingModel.updateOne({ _id: id }, { $set: set, $push: { events: entry } });
}
