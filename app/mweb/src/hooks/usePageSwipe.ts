import { useEffect, useRef } from 'react';
import { swipeDirection, type SwipeDirection } from '@duncit/utils';

/** The side strips a phone reads for its own Back swipe. */
export const EDGE_PX = 24;

/** Whether something under the finger uses sideways movement itself. */
function keepsSwipe(target: Element, root: Element): boolean {
  let node: Element | null = target;
  while (node && node !== root) {
    // A swipe-to-delete row reads its own sideways drags.
    if (node.matches('input, textarea, [role="slider"], [data-swipe-row]')) return true;
    if (node.scrollWidth > node.clientWidth) {
      const { overflowX } = globalThis.getComputedStyle(node);
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * A one-finger sideways swipe over the page, the touch twin of the app's
 * `PageSwipe`. The header, the bottom bar, dialogs and rows that scroll
 * sideways keep their own touches.
 */
export function usePageSwipe(onSwipe: (way: SwipeDirection) => void): void {
  // A ref, so the listeners are attached once and still call the latest handler.
  const handler = useRef(onSwipe);
  useEffect(() => {
    handler.current = onSwipe;
  }, [onSwipe]);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;

    const onStart = (event: TouchEvent) => {
      start = null;
      const root = document.getElementById('main-scroll');
      const target = event.target;
      if (event.touches.length !== 1 || !(target instanceof Element) || !root?.contains(target)) return;
      const { clientX: x, clientY: y } = event.touches[0];
      if (x < EDGE_PX || x > globalThis.innerWidth - EDGE_PX || keepsSwipe(target, root)) return;
      start = { x, y };
    };

    const onEnd = (event: TouchEvent) => {
      if (!start) return;
      const { clientX, clientY } = event.changedTouches[0];
      const way = swipeDirection(clientX - start.x, clientY - start.y);
      start = null;
      if (way) handler.current(way);
    };

    const onCancel = () => {
      start = null;
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onCancel);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, []);
}
