import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import { FramePainter } from './FramePainter';

export interface Picture {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** True once there has been a frame to show. */
  drawn: boolean;
}

/** The canvas the live frames are drawn on. */
export function useFrames(): Picture & { paint: (frame: ArrayBuffer) => void } {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const painter = useMemo(() => new FramePainter(() => canvasRef.current, () => setDrawn(true)), []);
  const paint = useCallback(
    (frame: ArrayBuffer) => {
      painter.push(frame);
    },
    [painter],
  );
  return { canvasRef, drawn, paint };
}
