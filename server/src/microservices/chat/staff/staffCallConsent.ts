import { threadKey } from './staffChat.model';

/**
 * Whether the other person on a call agreed to it being recorded.
 *
 * The recording is made in a browser, so this server cannot see one start. What
 * it can do is be the only witness of the agreement: a person asks, the other
 * answers, and only an answer seen here is written on the call. A recording
 * without one is never transcribed (see staffCall.speech.ts). Kept in memory
 * like the call itself; a restart mid-call forgets the answer, and the
 * recording is then simply not read.
 */

export interface RecordingConsent {
  requested_by: string;
  granted_by: string;
  granted_at: Date;
}

/** Who each person is talking to right now: set by an answer, not by a ring. */
const talkingTo = new Map<string, string>();
/** Asked and not answered yet, by conversation: who asked. */
const asked = new Map<string, string>();
const granted = new Map<string, RecordingConsent>();

export const inCall = (meId: string, peerId: string): boolean => talkingTo.get(meId) === peerId && talkingTo.get(peerId) === meId;

/** The call was picked up. What was agreed on an earlier call does not carry over. */
export function callConnected(a: string, b: string): void {
  const key = threadKey(a, b);
  asked.delete(key);
  granted.delete(key);
  talkingTo.set(a, b);
  talkingTo.set(b, a);
}

/** A browser came back with its call still up. It speaks for itself only. */
export function callResumed(meId: string, peerId: string): void {
  talkingTo.set(meId, peerId);
}

/** The call is over. The agreement stays until the call is written down. */
export function callOver(a: string, b: string): void {
  if (talkingTo.get(a) === b) talkingTo.delete(a);
  if (talkingTo.get(b) === a) talkingTo.delete(b);
  asked.delete(threadKey(a, b));
}

/** False when there is no call to record. */
export function askToRecord(meId: string, peerId: string): boolean {
  if (!inCall(meId, peerId)) return false;
  asked.set(threadKey(meId, peerId), meId);
  return true;
}

/** Answer the other person's question. False when they never asked one. */
export function answerToRecord(meId: string, peerId: string, allowed: boolean): boolean {
  const key = threadKey(meId, peerId);
  if (!inCall(meId, peerId) || asked.get(key) !== peerId) return false;
  asked.delete(key);
  if (allowed) granted.set(key, { requested_by: peerId, granted_by: meId, granted_at: new Date() });
  return true;
}

/** What was agreed on the call that just ended, for its row. Given once. */
export function takeConsent(a: string, b: string): RecordingConsent | null {
  const key = threadKey(a, b);
  const consent = granted.get(key) ?? null;
  granted.delete(key);
  return consent;
}
