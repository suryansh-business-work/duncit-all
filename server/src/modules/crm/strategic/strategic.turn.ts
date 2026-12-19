import { setTimeout as pause } from 'node:timers/promises';
import { GraphQLError } from 'graphql';
import { model, Schema } from 'mongoose';
import { logs } from '@observability/log';

/**
 * Looking for a lead and then making one is two steps, and a research and a
 * finished onboarding can be at it for the same person in the same second:
 * both would find nobody, and both would make a lead. They take turns instead.
 * A turn left by a server that died runs out on its own.
 */

const HOLD_MS = 30_000;
/** Longer than a turn can be held, so a dead server's turn is waited out. */
const WAIT_MS = 45_000;
const RETRY_MS = 100;
const KEY = 'crm-lead';

const turnSchema = new Schema({ key: { type: String, required: true, unique: true }, expires_at: { type: Date, required: true } }, { versionKey: false });
turnSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
export const StrategicTurnModel = model('StrategicTurn', turnSchema);

async function take(): Promise<unknown> {
  await StrategicTurnModel.deleteOne({ key: KEY, expires_at: { $lt: new Date() } });
  try {
    return (await StrategicTurnModel.create({ key: KEY, expires_at: new Date(Date.now() + HOLD_MS) }))._id;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    return null;
  }
}

/** The turn, asked for again and again until it is free or the time is over. */
async function takeBefore(giveUpAt: number): Promise<unknown> {
  const turn = await take();
  if (turn) return turn;
  if (Date.now() >= giveUpAt) throw new GraphQLError('The CRM is busy with another lead. Try again in a minute.', { extensions: { code: 'CONFLICT' } });
  await pause(RETRY_MS);
  return takeBefore(giveUpAt);
}

/** Run `work` while nobody else in Strategic Onboarding looks for or makes a CRM lead. */
export async function leadTurn<T>(work: () => Promise<T>, waitMs = WAIT_MS): Promise<T> {
  const turn = await takeBefore(Date.now() + waitMs);
  try {
    return await work();
  } finally {
    await StrategicTurnModel.deleteOne({ _id: turn }).catch((error: unknown) => logs.server.warn('strategic', 'leadTurn', { error, msg: 'the turn was not given back; it runs out by itself' }));
  }
}
