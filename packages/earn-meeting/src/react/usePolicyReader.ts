import { useCallback, useEffect, useRef, useState } from 'react';
import { activeSectionId, isReadToEnd, type SectionTop } from '../policy-reading';

/** How far below the box's top a section must reach to count as the one being read. */
const READING_LINE_PX = 48;

/**
 * The drawer's scroll state: whether the visitor has reached the end (which
 * unlocks Accept) and which policy is in view (which the side list marks).
 * Reaching the end once is enough; scrolling back up does not lock Accept again.
 *
 * `resetKey` changes whenever the drawer shows something else, so a new read
 * starts from the top with Accept locked.
 */
export function usePolicyReader(resetKey: string) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());
  const [readToEnd, setReadToEnd] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  const measure = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const sections: SectionTop[] = [...sectionRefs.current.entries()]
      .map(([id, node]) => ({ id, top: node.offsetTop }))
      .sort((a, b) => a.top - b.top);
    setActiveId(activeSectionId(sections, box, READING_LINE_PX));
    if (isReadToEnd(box)) setReadToEnd(true);
  }, []);

  useEffect(() => {
    setReadToEnd(false);
    setActiveId(null);
    if (boxRef.current) boxRef.current.scrollTop = 0;
    // Text shorter than the box is read as soon as it lays out.
    const frame = globalThis.requestAnimationFrame(measure);
    return () => globalThis.cancelAnimationFrame(frame);
  }, [resetKey, measure]);

  const sectionRef = useCallback(
    (id: string) => (node: HTMLElement | null) => {
      if (node) sectionRefs.current.set(id, node);
      else sectionRefs.current.delete(id);
    },
    [],
  );

  /** Brings a policy's heading to the top of the box (the side list's jump). */
  const scrollToSection = useCallback((id: string) => {
    const box = boxRef.current;
    const node = sectionRefs.current.get(id);
    if (!box || !node) return;
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    box.scrollTo({ top: node.offsetTop, behavior: still ? 'auto' : 'smooth' });
  }, []);

  return { boxRef, sectionRef, readToEnd, activeId, onScroll: measure, scrollToSection };
}
