import { useCallback, useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '@mui/material';

const EDGE_SLACK = 4;

/** A scrolling row: whether either end is reached, and arrows that move it most of a screen at a time. */
export function useRail(count: number) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    // Runs only while the row is on the page: from its own effect, resize and scroll.
    const el = track.current as HTMLUListElement;
    setEdges({
      start: el.scrollLeft <= EDGE_SLACK,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - EDGE_SLACK,
    });
  }, []);

  useEffect(() => {
    measure();
    globalThis.addEventListener('resize', measure);
    return () => globalThis.removeEventListener('resize', measure);
  }, [measure, count]);

  const scroll = (direction: 1 | -1) => {
    const el = track.current as HTMLUListElement;
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  return { track, edges, measure, scroll };
}
