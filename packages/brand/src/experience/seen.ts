import type { Bag } from './bag';

/** How long something has to be on screen to count as seen. */
const SEEN_MS = 1000;
const HALF = 0.5;

/** Half of it is on screen, or it fills half of the window (a block taller than the window never shows half of itself). */
function isHalfSeen(entry: IntersectionObserverEntry): boolean {
  if (!entry.isIntersecting) return false;
  return entry.intersectionRatio >= HALF || entry.intersectionRect.height >= globalThis.innerHeight * HALF;
}

/** Calls back once the visitor has had an element in front of them for a second. */
export function whenSeen(element: Element, bag: Bag, onSeen: () => void): void {
  if (typeof IntersectionObserver === 'undefined') {
    onSeen();
    return;
  }
  let timer = 0;
  const observer = new IntersectionObserver(
    (entries) => {
      globalThis.clearTimeout(timer);
      if (!entries.some(isHalfSeen)) return;
      timer = Number(
        globalThis.setTimeout(() => {
          observer.disconnect();
          onSeen();
        }, SEEN_MS)
      );
    },
    { threshold: [0, HALF / 2, HALF] }
  );
  observer.observe(element);
  bag.add(() => {
    globalThis.clearTimeout(timer);
    observer.disconnect();
  });
}
