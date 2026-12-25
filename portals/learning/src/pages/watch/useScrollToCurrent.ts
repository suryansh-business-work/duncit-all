import { useEffect, useRef } from 'react';

/**
 * Keeps the open video in view inside its list. Only the list's own scroll is
 * moved, and only when the video changes: the page stays where it is.
 */
export function useScrollToCurrent(currentId: string) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = ref.current;
    const item = list?.querySelector<HTMLElement>('[data-current]');
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [currentId]);
  return ref;
}
