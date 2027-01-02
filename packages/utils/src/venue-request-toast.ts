/**
 * The booking requests still waiting on a venue owner, watched for the card
 * that stays at the foot of the app until each one is answered. Shared by mWeb
 * and the native apps, which differ only in how the card is drawn.
 */

/** One row of `venueSlotRequests`, as the card reads it. */
export interface PendingVenueRequest {
  slot_id: string;
  venue_id: string;
  venue_name: string;
  pod_id: string;
  pod_title: string;
  start_at: string;
  /** Null for a request made before offers. */
  offer?: { status: string } | null;
  /** Seconds left, as the server counted them, until it cancels itself unanswered. */
  auto_cancel_in_seconds?: number | null;
}

/** A waiting request with its deadline on this device's clock; null where the server sent none. */
export interface WaitingVenueRequest extends PendingVenueRequest {
  cancels_at: number | null;
}

/** How often the card re-reads while the app is on screen. */
export const VENUE_REQUESTS_POLL_MS = 20_000;
/** A page change or a return to the app re-reads too, never more often than this. */
export const VENUE_REQUESTS_MIN_GAP_MS = 10_000;
/** With this long left or less, a countdown turns from the warning colour to the error colour. */
export const VENUE_REQUEST_URGENT_MS = 60 * 60 * 1000;
/** The longest wait a timer takes; a later deadline is looked at again then. */
const MAX_TIMER_MS = 2_000_000_000;

export const isVenueRequestUrgent = (msLeft: number): boolean => msLeft <= VENUE_REQUEST_URGENT_MS;

/** "H:MM:SS", digits only so it reads the same in every language; never below zero. */
export function formatCountdown(msLeft: number): string {
  const total = Math.ceil(Math.max(0, msLeft) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

/** Two reads of one deadline differ by rounding and travel time, never by this much. */
const SAME_DEADLINE_MS = 2000;

/**
 * Calls `onTick` with the time left, then again each time the shown second
 * changes, so every countdown of one deadline moves together. Returns its stop.
 */
export function tickCountdown(cancelsAt: number, onTick: (msLeft: number) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    const left = cancelsAt - Date.now();
    onTick(Math.max(0, left));
    if (left > 0) timer = setTimeout(tick, left % 1000 || 1000);
  };
  tick();
  return () => clearTimeout(timer);
}

/** The deadline on this device's clock, kept as it was when a re-read only wobbles it. */
function deadlineOf(row: WatchedRow, now: number, known: number | null | undefined): number | null {
  if (row.auto_cancel_in_seconds === null || row.auto_cancel_in_seconds === undefined) return null;
  const read = now + row.auto_cancel_in_seconds * 1000;
  return known && Math.abs(read - known) < SAME_DEADLINE_MS ? known : read;
}

const urgency = (row: { cancels_at: number | null }): number => row.cancels_at ?? Number.MAX_SAFE_INTEGER;

/** A request waits on the venue until it is answered; a countered one waits on the host. */
export const awaitingVenueRequests = (rows: readonly PendingVenueRequest[]): PendingVenueRequest[] =>
  rows.filter((row) => !row.offer || row.offer.status === 'SENT');

const listeners = new Set<() => void>();

export function onVenueRequestsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Said after a request is answered, so the card's count drops at once. */
export function venueRequestsChanged(): void {
  listeners.forEach((listener) => listener());
}

/** A row with its deadline on this device's clock. */
export type WaitingRow<Row> = Row & { cancels_at: number | null };

/** What the watcher needs of a row: one key and the seconds left. */
export interface WatchedRow {
  slot_id: string;
  auto_cancel_in_seconds?: number | null;
}

interface WatchOptions<Row extends WatchedRow> {
  load: () => Promise<readonly Row[]>;
  /** Which of the read rows wait on this reader. Left out: a venue owner's unanswered requests. */
  waiting?: (rows: readonly Row[]) => readonly Row[];
  /** The requests still waiting, the one closest to cancelling first. */
  onRows: (rows: WaitingRow<Row>[]) => void;
  onError: (error: unknown) => void;
  /** False while the app is in the background: the interval then reads nothing. */
  isVisible: () => boolean;
}

export interface VenueRequestWatch {
  refresh: () => Promise<void>;
  refreshIfStale: () => Promise<void>;
  stop: () => void;
}

/**
 * Reads the requests now, on an interval and whenever one is answered. One read
 * runs at a time; a refresh asked during it reads once more afterwards, and the
 * older answer is dropped. A failed read leaves the last rows as they were.
 * A request leaves the moment its countdown ends, and the list is read again.
 */
export function watchVenueRequests<Row extends WatchedRow = PendingVenueRequest>({
  load,
  waiting = awaitingVenueRequests as unknown as (rows: readonly Row[]) => readonly Row[],
  onRows,
  onError,
  isVisible,
}: WatchOptions<Row>): VenueRequestWatch {
  let stopped = false;
  let loading = false;
  let again = false;
  let loadedAt = 0;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let known = new Map<string, number | null>();

  const show = (rows: WaitingRow<Row>[]) => {
    clearTimeout(expiry);
    const live = rows.filter((row) => row.cancels_at === null || row.cancels_at > Date.now());
    onRows(live);
    const next = live[0]?.cancels_at;
    if (next === null || next === undefined) return;
    expiry = setTimeout(() => {
      show(live);
      refresh();
    }, Math.min(next - Date.now(), MAX_TIMER_MS));
  };

  const read = async () => {
    loadedAt = Date.now();
    try {
      const rows = await load();
      const now = Date.now();
      const timed = waiting(rows).map((row) => ({ ...row, cancels_at: deadlineOf(row, now, known.get(row.slot_id)) }));
      if (stopped || again) return;
      known = new Map(timed.map((row) => [row.slot_id, row.cancels_at]));
      show(timed.sort((a, b) => urgency(a) - urgency(b)));
    } catch (error) {
      if (!stopped) onError(error);
    }
  };

  const refresh = async () => {
    if (stopped) return;
    if (loading) {
      again = true;
      return;
    }
    loading = true;
    do {
      again = false;
      await read();
    } while (again && !stopped);
    loading = false;
  };

  const refreshIfStale = async () => {
    if (Date.now() - loadedAt >= VENUE_REQUESTS_MIN_GAP_MS) await refresh();
  };

  const timer = setInterval(() => {
    if (isVisible()) refresh();
  }, VENUE_REQUESTS_POLL_MS);
  const unsubscribe = onVenueRequestsChanged(refresh);

  return {
    refresh,
    refreshIfStale,
    stop: () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(expiry);
      unsubscribe();
    },
  };
}
