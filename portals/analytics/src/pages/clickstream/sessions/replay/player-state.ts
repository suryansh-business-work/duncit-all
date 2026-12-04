/**
 * The replay player's clock as a reducer: where it is, whether it runs, how
 * fast, and whether it jumps over quiet stretches. Pure, so every control is
 * tested without timers.
 */

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

/** A stretch with no event longer than this is skipped when Skip inactivity is on. */
export const INACTIVITY_MS = 3000;
/** Where a skip lands: just before the next event, so it is seen happening. */
const SKIP_LEAD_MS = 500;

export interface PlayerState {
  at: number;
  duration: number;
  playing: boolean;
  speed: Speed;
  skipInactive: boolean;
  /** Bumped on every jump (seek, previous/next, skip) so a DOM replayer re-syncs. */
  seekToken: number;
}

export type PlayerAction =
  | { type: 'toggle' }
  | { type: 'pause' }
  | { type: 'seek'; at: number }
  | { type: 'tick'; elapsed: number; eventTimes: readonly number[] }
  | { type: 'speed'; speed: Speed }
  | { type: 'skipInactive'; on: boolean }
  | { type: 'next'; eventTimes: readonly number[] }
  | { type: 'previous'; eventTimes: readonly number[] };

export const initialPlayer = (duration: number): PlayerState => ({
  at: 0,
  duration: Math.max(0, duration),
  playing: false,
  speed: 1,
  skipInactive: true,
  seekToken: 0,
});

const clamp = (value: number, max: number) => Math.min(Math.max(0, value), max);

/** The first event strictly after `at`. */
export const nextEventAfter = (times: readonly number[], at: number) => times.find((time) => time > at);

/** The last event strictly before `at` (with a small margin, so pressing twice keeps going back). */
export const previousEventBefore = (times: readonly number[], at: number) => [...times].reverse().find((time) => time < at - 250);

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'toggle':
      // Play from the start again once the end was reached.
      if (!state.playing && state.at >= state.duration) return { ...state, at: 0, playing: true, seekToken: state.seekToken + 1 };
      return { ...state, playing: !state.playing };
    case 'pause':
      return { ...state, playing: false };
    case 'seek':
      return { ...state, at: clamp(action.at, state.duration), seekToken: state.seekToken + 1 };
    case 'speed':
      return { ...state, speed: action.speed };
    case 'skipInactive':
      return { ...state, skipInactive: action.on };
    case 'next': {
      const next = nextEventAfter(action.eventTimes, state.at);
      return next === undefined ? state : { ...state, at: clamp(next, state.duration), seekToken: state.seekToken + 1 };
    }
    case 'previous': {
      const previous = previousEventBefore(action.eventTimes, state.at) ?? 0;
      return { ...state, at: previous, seekToken: state.seekToken + 1 };
    }
    case 'tick': {
      if (!state.playing) return state;
      let at = state.at + action.elapsed * state.speed;
      let jumped = false;
      if (state.skipInactive) {
        const next = nextEventAfter(action.eventTimes, at);
        if (next !== undefined && next - at > INACTIVITY_MS) {
          at = next - SKIP_LEAD_MS;
          jumped = true;
        }
      }
      if (at >= state.duration) return { ...state, at: state.duration, playing: false };
      return { ...state, at, seekToken: jumped ? state.seekToken + 1 : state.seekToken };
    }
    default:
      return state;
  }
}
