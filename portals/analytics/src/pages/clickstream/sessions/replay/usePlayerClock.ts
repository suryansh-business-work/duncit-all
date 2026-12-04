import { useEffect, useReducer, type Dispatch } from 'react';
import { initialPlayer, playerReducer, type PlayerAction, type PlayerState } from './player-state';

/** The player's state, advanced on every animation frame while it plays. */
export function usePlayerClock(duration: number, eventTimes: readonly number[]): [PlayerState, Dispatch<PlayerAction>] {
  const [state, dispatch] = useReducer(playerReducer, duration, initialPlayer);
  useEffect(() => {
    if (!state.playing) return undefined;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      dispatch({ type: 'tick', elapsed: now - last, eventTimes });
      last = now;
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [state.playing, eventTimes]);
  return [state, dispatch];
}
