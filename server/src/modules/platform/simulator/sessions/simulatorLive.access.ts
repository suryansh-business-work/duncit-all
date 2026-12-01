import { z } from 'zod';
import { resolveAuthUser } from '@context';
import { actorOf, can, type SimulatorActor } from '../access/simulatorAccess.service';
import { OBJECT_ID } from '../simulator.constants';
import { workerJson } from '../worker/simulatorWorker.client';
import { assertLive, drivableSession, visibleSession } from './simulatorSession.store';

/**
 * Who is on the other end of a socket. The handshake's roles are the token's
 * own, so the account is read again here — and again every half minute while
 * it is driving, so a seat taken away stops mid-session.
 */

const RECHECK_MS = 30_000;

export interface LiveClient {
  token: string;
  actor: SimulatorActor | null;
  checkedAt: number;
}

export async function liveActor(client: LiveClient, now = Date.now()): Promise<SimulatorActor | null> {
  if (client.actor && now - client.checkedAt < RECHECK_MS) return client.actor;
  const user = client.token ? await resolveAuthUser(`Bearer ${client.token}`) : null;
  client.actor = user ? await actorOf(user, 'HUMAN') : null;
  client.checkedAt = now;
  return client.actor;
}

const watchInput = z.object({ session_id: z.string().regex(OBJECT_ID) });

/** The session this person may watch, or null. */
export async function watchable(client: LiveClient, raw: unknown): Promise<string | null> {
  const parsed = watchInput.safeParse(raw);
  const actor = parsed.success ? await liveActor(client) : null;
  if (!parsed.success || !actor || !can(actor, 'simulator.view')) return null;
  const doc = await visibleSession(parsed.data.session_id, actor).catch(() => null);
  if (!doc) return null;
  assertLive(doc);
  return String(doc._id);
}

const inputMessage = watchInput.extend({ events: z.array(z.record(z.string(), z.unknown())).min(1).max(60) });

/**
 * A person's own hand on the session: theirs, under their control, and they may
 * interact. The worker checks each event by its own schema.
 */
export async function applyLiveInput(client: LiveClient, raw: unknown): Promise<string> {
  const parsed = inputMessage.safeParse(raw);
  if (!parsed.success) return 'INVALID';
  const actor = await liveActor(client);
  if (!actor || !can(actor, 'simulator.interact')) return 'FORBIDDEN';
  const doc = await drivableSession(parsed.data.session_id, actor).catch(() => null);
  if (!doc) return 'NOT_FOUND';
  if (doc.control !== 'HUMAN') return 'AI_CONTROL';
  await workerJson('browser', `/sessions/${doc._id}/input`, { method: 'POST', body: { events: parsed.data.events }, timeoutMs: 10_000 });
  return 'OK';
}
