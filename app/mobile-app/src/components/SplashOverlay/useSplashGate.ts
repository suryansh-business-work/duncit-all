import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { motion } from '@duncit/auth-tokens';
import { SPLASH_TIMING } from '@duncit/utils';

interface SplashGate {
  /** The app underneath can be shown. */
  ready: boolean;
  /** The splash's own art is on screen. */
  settled: boolean;
  isVideo: boolean;
  reduceMotion: boolean;
  onDone?: () => void;
}

/**
 * When the boot splash leaves: once the app is ready and the art has had its
 * moment (or the longest wait is over), it fades out and reports `onDone`.
 */
export function useSplashGate({ ready, settled, isVideo, reduceMotion, onDone }: SplashGate) {
  const [held, setHeld] = useState(false);
  const [capped, setCapped] = useState(false);
  const [gone, setGone] = useState(false);
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const cap = setTimeout(() => setCapped(true), SPLASH_TIMING.max);
    return () => clearTimeout(cap);
  }, []);

  useEffect(() => {
    if (!settled) return undefined;
    const hold = setTimeout(
      () => setHeld(true),
      isVideo ? SPLASH_TIMING.videoHold : SPLASH_TIMING.imageHold,
    );
    return () => clearTimeout(hold);
  }, [settled, isVideo]);

  const leaving = ready && (held || capped);

  useEffect(() => {
    if (!leaving) return undefined;
    const exit = Animated.timing(opacity, {
      toValue: 0,
      duration: reduceMotion ? 0 : motion.slide,
      useNativeDriver: true,
    });
    exit.start(({ finished }) => {
      if (!finished) return;
      setGone(true);
      onDone?.();
    });
    return () => exit.stop();
  }, [leaving, opacity, reduceMotion, onDone]);

  return { gone, opacity };
}
