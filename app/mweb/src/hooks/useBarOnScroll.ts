import { useEffect, useState } from 'react';
import { BAR_SHOWN, barAfterScroll, type BarScrollState } from '@duncit/utils';

/**
 * Whether the bottom menu is out of the way: it leaves as the reader moves down
 * the page in `#main-scroll` and comes back on the first move up. `on` is false
 * where a page is laid out against the menu. A new page opens with it in place.
 * Native twin: BottomNav/BarScroll.
 */
export function useBarOnScroll(on: boolean, page: string): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    setHidden(false);
    const scroller = on ? document.getElementById('main-scroll') : null;
    if (!scroller) return undefined;
    let state: BarScrollState = { ...BAR_SHOWN, mark: scroller.scrollTop };
    const follow = () => {
      state = barAfterScroll(state, scroller.scrollTop, scroller.scrollHeight - scroller.clientHeight);
      setHidden(state.hidden);
    };
    scroller.addEventListener('scroll', follow, { passive: true });
    return () => scroller.removeEventListener('scroll', follow);
  }, [on, page]);
  return hidden;
}
