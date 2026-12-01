import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { attachInput } from './attachInput';
import type { InputEvent, Viewport } from './input';
import { InputQueue } from './InputQueue';

interface Options {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  viewport: Viewport;
  touch: boolean;
  /** Whether this person's hand may drive the session now. */
  enabled: boolean;
  send: (events: InputEvent[]) => Promise<string>;
}

export interface Hand {
  /** Why the last thing done by hand was not taken; empty when it was. */
  refusal: string;
  pressKey: (key: string) => void;
  typeText: (text: string) => void;
}

/** A person's hand on the picture: pointer, wheel, touch and keyboard. */
export function useHand({ canvasRef, viewport, touch, enabled, send }: Options): Hand {
  const [refusal, setRefusal] = useState('');
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const queue = useMemo(() => new InputQueue(send, (code) => setRefusal(code === 'OK' ? '' : code)), [send]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return undefined;
    return attachInput(canvas, { viewport: () => viewportRef.current, touch, push: (event) => queue.push(event) });
  }, [canvasRef, enabled, queue, touch]);
  // After the hand has let go of everything it held.
  useEffect(() => () => queue.stop(), [queue]);

  const pressKey = useCallback(
    (key: string) => {
      queue.push({ kind: 'KEY', action: 'down', key });
      queue.push({ kind: 'KEY', action: 'up', key });
    },
    [queue],
  );
  const typeText = useCallback((text: string) => queue.push({ kind: 'TEXT', text }), [queue]);

  return { refusal, pressKey, typeText };
}
