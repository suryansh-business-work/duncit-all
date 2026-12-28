import type { FloorProblem } from '../tables/useFloorQuery';
import type { LoadStateLike } from '../devices/LoadStates';

/** The state around a Venue Smart read whose last answer stays on screen when a later refresh fails. */
export const keepingLast = (read: LoadStateLike & { data: unknown }): LoadStateLike => ({
  loading: read.loading,
  failed: read.failed && read.data === null,
  off: read.off,
  retry: read.retry,
});

/** The same for the reads that say what went wrong as a `problem` (the floor plan, the orders board). */
export const problemState = (
  data: unknown,
  problem: FloorProblem,
  retry: () => unknown,
): LoadStateLike => ({
  loading: data === null && problem === null,
  failed: problem === 'failed' && data === null,
  off: problem === 'off',
  retry: () => void retry(),
});
