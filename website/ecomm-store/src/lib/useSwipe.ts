import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** How far a finger must travel sideways before it counts as a swipe. */
const SWIPE_PX = 40;

/**
 * Pointer handlers that turn a sideways swipe into previous / next. The frame
 * they go on sets `touch-action: pan-y pinch-zoom`, so the page still scrolls
 * and zooms while a horizontal drag reaches these handlers instead.
 */
export function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      swiped.current = false;
      start.current = { x: event.clientX, y: event.clientY };
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const dx = event.clientX - from.x;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(event.clientY - from.y)) return;
      swiped.current = true;
      (dx < 0 ? onNext : onPrev)();
    },
    onPointerCancel: () => {
      start.current = null;
    },
    /** A mouse let go over a link after a swipe clicks it: the swipe was the wish, not the link. */
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!swiped.current) return;
      swiped.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
