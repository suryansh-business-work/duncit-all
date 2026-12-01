import type { BackoffOptions } from './backoff.js';

/** Every wait in the bridge, in one place; a test shortens them all at once. */
export interface Timings {
  /** How often ComfyUI is asked where a run is. */
  pollMs: number;
  /** How often the reporter looks whether there is something to say. */
  tickMs: number;
  /** The least time between two reports of the same phase. */
  stepEveryMs: number;
  /** A report is sent this often even when nothing changed: it is what keeps the job this computer's. */
  keepAliveMs: number;
  /** How often the server hears from this computer while it renders. */
  heartbeatMs: number;
  /** How long ComfyUI may be gone mid-run before the run is given up. */
  comfyGoneMs: number;
  /** The wait before asking again when the server said this computer cannot render yet. */
  lockedMs: number;
  backoff: BackoffOptions;
}

export const TIMINGS: Timings = {
  pollMs: 2000,
  tickMs: 500,
  stepEveryMs: 2000,
  keepAliveMs: 20_000,
  heartbeatMs: 15_000,
  comfyGoneMs: 10 * 60_000,
  lockedMs: 5000,
  backoff: {},
};
