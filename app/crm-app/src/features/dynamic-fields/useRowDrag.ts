import { useRef, useState } from 'react';
import { Animated } from 'react-native';

/**
 * Where a row dragged `dy` points from `from` lands: it passes a neighbour once
 * it is over half of it. `gap` is the space between rows.
 */
export function dropIndex(
  heights: readonly number[],
  gap: number,
  from: number,
  dy: number,
): number {
  const step = dy < 0 ? -1 : 1;
  let left = Math.abs(dy);
  let index = from;
  for (;;) {
    const next = heights[index + step];
    if (next === undefined || left <= gap + next / 2) return index;
    left -= gap + next;
    index += step;
  }
}

/**
 * Dragging a row of a list by its handle: the row follows the finger, and its
 * new place is handed over when it is let go.
 */
export function useRowDrag(
  ids: readonly string[],
  gap: number,
  onDrop: (from: number, to: number) => void,
) {
  const [dragging, setDragging] = useState<string | null>(null);
  const offset = useRef(new Animated.Value(0)).current;
  const heights = useRef(new Map<string, number>()).current;

  const settle = () => {
    offset.setValue(0);
    setDragging(null);
  };
  const drop = (id: string, dy: number) => {
    const from = ids.indexOf(id);
    const measured = ids.map((row) => heights.get(row) ?? 0);
    const to = from < 0 ? from : dropIndex(measured, gap, from, dy);
    settle();
    if (to !== from) onDrop(from, to);
  };

  return {
    dragging,
    offset,
    /** A row says how tall it is, so the drop knows what it passed. */
    measure: (id: string, height: number) => heights.set(id, height),
    start: setDragging,
    move: (dy: number) => offset.setValue(dy),
    drop,
    /** The touch was taken away (a call came in): nothing moves. */
    cancel: settle,
  };
}
