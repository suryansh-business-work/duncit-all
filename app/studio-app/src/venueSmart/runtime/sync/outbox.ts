import { logs } from '@duncit/logs';

import type { VenueOccupancyUpdateInput } from '@/generated/graphql/graphql';

import type { FootfallItem, GapItem } from './payloads';

/**
 * What the phone counted and the server has not confirmed yet, oldest first.
 * While the internet is down everything waits here; each list keeps at most
 * its limit and the oldest entries go first, counted in `dropped` so the
 * screen can say counts were lost. Plain data: it is saved on the phone as is.
 */
export interface Outbox {
  footfall: FootfallItem[];
  gaps: GapItem[];
  occupancy: VenueOccupancyUpdateInput[];
  /** Entries thrown away (queue full, or refused by the server as too old or wrong). */
  dropped: number;
}

/**
 * The limits. A batch closes at least once a minute, so 600 door batches hold
 * about ten hours offline; table changes are rarer.
 */
export const OUTBOX_LIMITS = { footfall: 600, gaps: 200, occupancy: 2000 } as const;

export const emptyOutbox = (): Outbox => ({ footfall: [], gaps: [], occupancy: [], dropped: 0 });

function capped<T>(items: readonly T[], limit: number): { kept: T[]; dropped: number } {
  const dropped = Math.max(0, items.length - limit);
  return { kept: items.slice(dropped), dropped };
}

/** Adds what a frame or a sealed batch produced; over a limit, the oldest are dropped. */
export function enqueue(
  outbox: Outbox,
  add: {
    footfall?: readonly FootfallItem[];
    gaps?: readonly GapItem[];
    occupancy?: readonly VenueOccupancyUpdateInput[];
  },
): Outbox {
  const known = new Set(outbox.footfall.map((item) => item.batchId));
  // A batch resent from the saved queue is the same batch: queue it once.
  const footfall = capped(
    [...outbox.footfall, ...(add.footfall ?? []).filter((item) => !known.has(item.batchId))],
    OUTBOX_LIMITS.footfall,
  );
  const gaps = capped([...outbox.gaps, ...(add.gaps ?? [])], OUTBOX_LIMITS.gaps);
  const occupancy = capped(
    [...outbox.occupancy, ...(add.occupancy ?? [])],
    OUTBOX_LIMITS.occupancy,
  );
  return {
    footfall: footfall.kept,
    gaps: gaps.kept,
    occupancy: occupancy.kept,
    dropped: outbox.dropped + footfall.dropped + gaps.dropped + occupancy.dropped,
  };
}

/** One queue entry, as the sync loop sends them: door batches first (they are the counts), then gaps, then tables. */
export type OutboxEntry =
  | { kind: 'footfall'; item: FootfallItem }
  | { kind: 'gap'; item: GapItem }
  | { kind: 'occupancy'; items: VenueOccupancyUpdateInput[] };

/** The next thing to send, or null when everything is confirmed. Tables go up to `chunk` at a time. */
export function nextEntry(outbox: Outbox, chunk: number): OutboxEntry | null {
  const [footfall] = outbox.footfall;
  if (footfall) return { kind: 'footfall', item: footfall };
  const [gap] = outbox.gaps;
  if (gap) return { kind: 'gap', item: gap };
  if (outbox.occupancy.length > 0)
    return { kind: 'occupancy', items: outbox.occupancy.slice(0, chunk) };
  return null;
}

/**
 * The entry `nextEntry` gave is done: confirmed by the server, or `refused`
 * (dropped, never sent again). Entries are removed by identity, so whatever
 * was queued (or dropped for room) while the entry was on its way stays right.
 */
export function settleEntry(outbox: Outbox, entry: OutboxEntry, refused: boolean): Outbox {
  const done = new Set<unknown>(entry.kind === 'occupancy' ? entry.items : [entry.item]);
  const left = <T>(items: readonly T[]): T[] => items.filter((item) => !done.has(item));
  return {
    footfall: left(outbox.footfall),
    gaps: left(outbox.gaps),
    occupancy: left(outbox.occupancy),
    dropped: outbox.dropped + (refused ? done.size : 0),
  };
}

/** How many entries still wait for the server. */
export const pendingCount = (outbox: Outbox): number =>
  outbox.footfall.length + outbox.gaps.length + outbox.occupancy.length;

/** A saved queue read back, or an empty one when the text is not a queue (never trusted blindly). */
export function parseOutbox(text: string | null): Outbox {
  if (!text) return emptyOutbox();
  try {
    const value: unknown = JSON.parse(text);
    if (isOutbox(value)) return value;
    logs.mobileApp.warn('venue-smart', 'outboxShape', {});
  } catch (error) {
    logs.mobileApp.warn('venue-smart', 'outboxParse', {
      message: error instanceof Error ? error.name : 'unknown',
    });
  }
  return emptyOutbox();
}

function isOutbox(value: unknown): value is Outbox {
  return (
    typeof value === 'object' &&
    value !== null &&
    'footfall' in value &&
    Array.isArray(value.footfall) &&
    'gaps' in value &&
    Array.isArray(value.gaps) &&
    'occupancy' in value &&
    Array.isArray(value.occupancy) &&
    'dropped' in value &&
    typeof value.dropped === 'number'
  );
}
