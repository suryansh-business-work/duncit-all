import type { CountBatch, StreamGap, ZoneChange } from '@duncit/venue-vision';

import {
  VenueFootfallDirection,
  type VenueFootfallEventInput,
  type VenueOccupancyUpdateInput,
} from '@/generated/graphql/graphql';

/**
 * venue-vision's sealed batches and zone changes → what the server takes.
 * The server's limits (venueCamera.constants.ts) are mirrored here so a batch
 * the server would refuse is never sent again and again.
 */

const HOUR = 3_600_000;
/** How old a report may be (the server's REPORT_MAX_AGE_HOURS), with a minute's margin for the trip. */
export const REPORT_MAX_AGE_MS = 7 * 24 * HOUR - 60_000;
/** The longest single gap the server takes (GAP_MAX_HOURS). */
export const GAP_MAX_MS = 24 * HOUR;
/** The server's OCCUPANCY_BATCH_MAX. */
export const OCCUPANCY_CHUNK = 100;

/**
 * The stream id a counting run starts with: the camera and the run's start,
 * short enough that venue-vision's batch ids fit the server's 64 characters.
 */
export const streamIdOf = (cameraId: string, startedAt: number): string =>
  `${cameraId}-${startedAt.toString(36)}`;

/** venue-vision's `stream:seq:hash` as the server's batch name (letters, digits, - and _ only). */
export const batchIdOf = (batch: Pick<CountBatch, 'id'>): string => batch.id.split(':').join('_');

/** A door batch as the server takes it. */
export interface FootfallItem {
  batchId: string;
  events: VenueFootfallEventInput[];
}

/** A stretch the camera saw nothing (the stream stopped), as the server takes it. */
export interface GapItem {
  from: string;
  to: string;
}

const iso = (at: number): string => new Date(at).toISOString();
const isFresh = (at: number, now: number): boolean => at >= now - REPORT_MAX_AGE_MS;

/**
 * A sealed door batch → the server's batch, keeping only counts the server
 * still takes (at most a week old). Null when nothing is left to send: an
 * empty batch is the phone's own proof it was live, and the server refuses
 * a batch with no counts.
 */
export function footfallItemOf(batch: CountBatch, now: number): FootfallItem | null {
  const events = batch.events
    .filter((event) => isFresh(event.at, now))
    .map((event) => ({
      at: iso(event.at),
      direction: event.direction === 'in' ? VenueFootfallDirection.In : VenueFootfallDirection.Out,
    }));
  return events.length > 0 ? { batchId: batchIdOf(batch), events } : null;
}

/**
 * The stream gaps of a batch the server should hear about. A pause is the
 * venue's own choice (the server already knows), so only a stopped stream is
 * a gap; one longer than a day is sent in day-long pieces, and the part older
 * than a week is left out.
 */
export function gapItemsOf(gaps: readonly StreamGap[], now: number): GapItem[] {
  const items: GapItem[] = [];
  for (const gap of gaps) {
    if (gap.reason !== 'stream') continue;
    let from = Math.max(gap.start, now - REPORT_MAX_AGE_MS);
    while (from < gap.end) {
      const to = Math.min(gap.end, from + GAP_MAX_MS);
      items.push({ from: iso(from), to: iso(to) });
      from = to;
    }
  }
  return items;
}

/** Table changes as the server takes them (only those it still takes). */
export const occupancyUpdatesOf = (
  changes: readonly ZoneChange[],
  now: number,
): VenueOccupancyUpdateInput[] =>
  changes
    .filter((change) => isFresh(change.at, now))
    .map((change) => ({ table_id: change.tableId, occupied: change.occupied, at: iso(change.at) }));

/** Updates in pieces the server takes in one call. */
export function chunksOf<T>(items: readonly T[], size: number = OCCUPANCY_CHUNK): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    chunks.push(items.slice(start, start + size));
  return chunks;
}
