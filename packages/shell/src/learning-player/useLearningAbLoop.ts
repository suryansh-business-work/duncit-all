import { useCallback, useEffect, useState } from 'react';
import { loopJump, NO_LOOP, withLoopPoint, type LoopPoints } from './learningTime';

interface Args {
  position: number;
  seek: (seconds: number) => void;
}

/** The A–B loop: set A, set B, and the video jumps back to A each time it reaches B. */
export function useLearningAbLoop({ position, seek }: Args) {
  const [loop, setLoop] = useState<LoopPoints>(NO_LOOP);

  useEffect(() => {
    const target = loopJump(loop, position);
    if (target !== null) seek(target);
  }, [loop, position, seek]);

  const setPoint = useCallback((point: 'a' | 'b') => setLoop((current) => withLoopPoint(current, point, position)), [position]);
  const clear = useCallback(() => setLoop(NO_LOOP), []);

  return { loop, setPoint, clear, active: loop.a !== null && loop.b !== null };
}
