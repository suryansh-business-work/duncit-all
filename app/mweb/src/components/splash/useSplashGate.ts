import { useEffect, useState } from 'react';
import { motion } from '@duncit/auth-tokens';
import { SPLASH_TIMING } from '@duncit/utils';

interface SplashGate {
  /** The splash's own art is on screen. */
  settled: boolean;
  isVideo: boolean;
  reduceMotion: boolean;
  onDone: () => void;
}

/**
 * When the boot splash leaves: once the art has had its moment (or the longest
 * wait is over) it fades, then reports `onDone`. Answers true while fading.
 * Native twin: SplashOverlay/useSplashGate.
 */
export function useSplashGate({ settled, isVideo, reduceMotion, onDone }: SplashGate): boolean {
  const [held, setHeld] = useState(false);
  const [capped, setCapped] = useState(false);

  useEffect(() => {
    const cap = globalThis.setTimeout(() => setCapped(true), SPLASH_TIMING.max);
    return () => globalThis.clearTimeout(cap);
  }, []);

  useEffect(() => {
    if (!settled) return undefined;
    const hold = globalThis.setTimeout(
      () => setHeld(true),
      isVideo ? SPLASH_TIMING.videoHold : SPLASH_TIMING.imageHold,
    );
    return () => globalThis.clearTimeout(hold);
  }, [settled, isVideo]);

  const leaving = held || capped;

  useEffect(() => {
    if (!leaving) return undefined;
    const fade = globalThis.setTimeout(onDone, reduceMotion ? 0 : motion.slide);
    return () => globalThis.clearTimeout(fade);
  }, [leaving, reduceMotion, onDone]);

  return leaving;
}
