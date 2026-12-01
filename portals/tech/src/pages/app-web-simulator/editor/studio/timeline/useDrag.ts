import { useRef, useState, type PointerEvent } from 'react';
import { pxToMs } from './geometry';

/** Less than this is a click that wobbled, not a drag. */
const THRESHOLD_PX = 3;

interface Options {
  /** Where the thing is now. */
  originMs: number;
  zoom: number;
  /** What a moment under the pointer becomes: kept in range and drawn to its neighbours. */
  fit: (ms: number) => number;
  onDrop: (ms: number) => void;
}

/**
 * Dragging along the timeline. The drag is only drawn until it is let go and
 * lands as one change, so undo takes back the whole of it.
 */
export function useDrag({ originMs, zoom, fit, onDrop }: Options) {
  const from = useRef<number | null>(null);
  const [previewMs, setPreviewMs] = useState<number | null>(null);

  const stop = () => {
    from.current = null;
    setPreviewMs(null);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    from.current = event.clientX;
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (from.current === null) return;
    const moved = event.clientX - from.current;
    if (previewMs === null && Math.abs(moved) < THRESHOLD_PX) return;
    setPreviewMs(fit(originMs + pxToMs(moved, zoom)));
  };

  const onPointerUp = () => {
    if (previewMs !== null && previewMs !== originMs) onDrop(previewMs);
    stop();
  };

  return { previewMs, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: stop } };
}
