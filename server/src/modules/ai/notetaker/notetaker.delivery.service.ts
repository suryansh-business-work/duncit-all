/**
 * What a person can do with a meeting's deliveries (the messages the console's rules send): read them,
 * cancel one that is still waiting, and send one again. Reading follows the meeting; changing follows who may
 * change the meeting (its owner and the console's managers).
 */
import { GraphQLError } from 'graphql';
import { Types, isObjectIdOrHexString } from 'mongoose';
import type { AuthUser } from '@context';
import { assertAnySource, readableMeeting, writableMeeting } from './notetaker.access';
import { event } from './notetaker.events';
import { NotetakerMeetingModel } from './notetaker.model';
import { NotetakerDeliveryModel, type LeanNotetakerDelivery } from './notetakerDelivery.model';
import { ownerName } from './notetaker.calendar';

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const notFound = () => new GraphQLError('That delivery does not exist any more.', { extensions: { code: 'NOT_FOUND' } });

const iso = (value: Date | null): string | null => (value ? new Date(value).toISOString() : null);

export const toDeliveryView = (row: LeanNotetakerDelivery) => ({ ...row, id: String(row._id), meeting_id: String(row.meeting_id), run_at: iso(row.run_at), sent_at: iso(row.sent_at) });

async function load(id: string): Promise<LeanNotetakerDelivery> {
  if (!isObjectIdOrHexString(id)) throw notFound();
  const row = await NotetakerDeliveryModel.findById(id).lean<LeanNotetakerDelivery>();
  if (!row) throw notFound();
  return row;
}

async function change(user: AuthUser, id: string, from: readonly string[], set: Record<string, unknown>, action: string, refusal: string): Promise<LeanNotetakerDelivery> {
  // Deny by default: someone who uses no console's notetaker is refused before any delivery is looked up.
  assertAnySource(user);
  const row = await load(id);
  await writableMeeting(user, String(row.meeting_id));
  const res = await NotetakerDeliveryModel.findOneAndUpdate({ _id: row._id, status: { $in: from } }, { $set: set }, { new: true }).lean<LeanNotetakerDelivery>();
  if (!res) throw badInput(refusal);
  const by = await ownerName(new Types.ObjectId(user.id));
  await NotetakerMeetingModel.updateOne({ _id: row.meeting_id }, { $push: { events: event(action, by, `${row.channel} ${row.target}`) } });
  return res;
}

export const notetakerDeliveryService = {
  async list(user: AuthUser, meetingId: string): Promise<LeanNotetakerDelivery[]> {
    const meeting = await readableMeeting(user, meetingId);
    return NotetakerDeliveryModel.find({ meeting_id: meeting._id }).sort({ run_at: 1, created_at: 1 }).lean<LeanNotetakerDelivery[]>();
  },

  /** Send a message again now: one that failed, was cancelled, was skipped, or was sent. */
  retry: (user: AuthUser, id: string) =>
    change(user, id, ['FAILED', 'CANCELLED', 'SKIPPED', 'SENT'], { status: 'PENDING', attempts: 0, error: '', run_at: new Date() }, 'DELIVERY_RETRIED', 'A message that is waiting or being sent cannot be sent again.'),

  /** Stop a message that is still waiting for its time. */
  cancel: (user: AuthUser, id: string) => change(user, id, ['PENDING'], { status: 'CANCELLED', error: 'Cancelled by a person.' }, 'DELIVERY_CANCELLED', 'Only a message that is still waiting can be cancelled.'),
};
