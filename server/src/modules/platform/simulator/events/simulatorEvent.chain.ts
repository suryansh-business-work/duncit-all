import { createHash } from 'node:crypto';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { SimulatorEventModel, type ISimulatorEvent } from './simulatorEvent.model';

/**
 * The security history as a hash chain: each row's digest covers its own
 * content and the digest before it. Changing one, removing one or slipping one
 * in between breaks every digest after it, and `verifyChain` says where.
 *
 * Retention takes rows from the old end only, so verification starts at the
 * oldest row still there and trusts its recorded `chain_prev`. A row therefore
 * never ends before the one it follows, even when retention was shortened in
 * between: a hole that retention made would look like one somebody made.
 */

export type ChainableEvent = Omit<ISimulatorEvent, keyof import('mongoose').Document | 'chain_seq' | 'chain_prev' | 'chain_digest' | 'data'> & {
  data: Record<string, string | number | boolean>;
};

const CONTENT_FIELDS = [
  'category', 'type', 'result', 'correlation_id', 'actor_id', 'actor_kind', 'application_key', 'environment', 'device_name',
  'account_id', 'session_id', 'recording_id', 'project_id', 'operation', 'duration_ms', 'error_code', 'message',
] as const satisfies readonly (keyof ChainableEvent)[];

export function digestOf(event: ChainableEvent, seq: number, prev: string): string {
  const data = Object.entries(event.data).sort(([a], [b]) => a.localeCompare(b));
  const content = [seq, prev, event.at.toISOString(), ...CONTENT_FIELDS.map((field) => event[field]), data];
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

const MAX_ATTEMPTS = 5;

/** One append at a time in this process; a second process is caught by the unique index and retried. */
let queue: Promise<unknown> = Promise.resolve();

async function append(event: ChainableEvent, attempt = 1): Promise<void> {
  const last = await SimulatorEventModel.findOne({ chain_seq: { $type: 'number' } }).sort({ chain_seq: -1 }).select('chain_seq chain_digest expires_at').lean();
  const seq = (last?.chain_seq ?? 0) + 1;
  const prev = last?.chain_digest ?? '';
  const expires_at = last && last.expires_at > event.expires_at ? last.expires_at : event.expires_at;
  try {
    await SimulatorEventModel.create({ ...event, expires_at, chain_seq: seq, chain_prev: prev, chain_digest: digestOf(event, seq, prev) });
  } catch (error) {
    if (!isDuplicateKeyError(error) || attempt >= MAX_ATTEMPTS) throw error;
    await append(event, attempt + 1);
  }
}

export function appendChained(event: ChainableEvent): Promise<void> {
  const next = queue.then(() => append(event));
  queue = next.catch(() => undefined);
  return next;
}

export interface ChainReport {
  ok: boolean;
  checked: number;
  first_seq: number;
  last_seq: number;
  /** The first row that does not add up; 0 when every row does. */
  broken_at: number;
}

/** Recomputes the whole chain. */
export async function verifyChain(): Promise<ChainReport> {
  const report: ChainReport = { ok: true, checked: 0, first_seq: 0, last_seq: 0, broken_at: 0 };
  let prev: string | null = null;
  const cursor = SimulatorEventModel.find({ chain_seq: { $type: 'number' } }).sort({ chain_seq: 1 }).cursor();
  for await (const row of cursor) {
    const seq = row.chain_seq as number;
    const gap = report.checked > 0 && seq !== report.last_seq + 1;
    const relinked = prev !== null && row.chain_prev !== prev;
    const plain = { ...row.toObject(), data: Object.fromEntries(row.data) };
    const rewritten = digestOf(plain, seq, row.chain_prev) !== row.chain_digest;
    if (gap || relinked || rewritten) return { ...report, ok: false, broken_at: seq };
    if (report.checked === 0) report.first_seq = seq;
    report.checked += 1;
    report.last_seq = seq;
    prev = row.chain_digest;
  }
  return report;
}
