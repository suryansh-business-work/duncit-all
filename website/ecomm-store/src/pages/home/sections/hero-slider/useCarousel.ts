import { useEffect, useState, type FocusEvent } from 'react';

import { useColorMode } from '../../../../app/providers/ColorModeProvider';
import { useCarouselIndex } from '../../../../lib/useCarouselIndex';

/** How long a slide stays before the next one. */
export const SLIDE_MS = 6000;

/**
 * Carousel state: which slide shows, and whether it advances on its own.
 * Autoplay never starts for someone who asked for reduced motion, stops while
 * the pointer or keyboard focus is inside, and can be paused outright
 * (WCAG 2.2.2). An explicit Play runs even with the pointer or focus inside
 * (the button is inside the carousel, so it would otherwise seem dead), and an
 * explicit Pause always stops it.
 */
export function useCarousel(count: number) {
  // The OS setting or the store's own "reduce motion" preference (already OR-ed together).
  const reducedMotion = useColorMode().themePrefs.reduceMotion;
  const { index, goTo, next, prev } = useCarouselIndex(count);
  const [paused, setPaused] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const idle = !hovered && !focused;
  const playing = count > 1 && !reducedMotion && !paused && (resumed || idle);

  useEffect(() => {
    if (!playing) return undefined;
    // Counted afresh for every slide, so one the shopper picked stays its full time.
    const timer = globalThis.setTimeout(next, SLIDE_MS);
    return () => globalThis.clearTimeout(timer);
  }, [playing, next, index]);

  const togglePaused = () => {
    if (paused) {
      setPaused(false);
      setResumed(true);
    } else {
      setPaused(true);
      setResumed(false);
    }
  };

  return {
    index,
    playing,
    paused,
    canAutoplay: count > 1 && !reducedMotion,
    goTo,
    next,
    prev,
    togglePaused,
    bind: {
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      },
    },
  };
}
