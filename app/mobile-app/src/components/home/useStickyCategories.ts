import { useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { useClickstreamScroll } from '@/hooks/useClickstreamScroll';

/**
 * Whether Home has been scrolled past its category tiles, so the compact chips
 * take over. The tiles end where the top cluster does: give it `onTopLayout`,
 * and the page's scroll view `onScroll` (which still reports the clickstream).
 */
export function useStickyCategories() {
  const trackScroll = useClickstreamScroll('home-feed');
  const tilesEnd = useRef(0);
  const [pinned, setPinned] = useState(false);
  return {
    pinned,
    onTopLayout: (event: LayoutChangeEvent) => {
      tilesEnd.current = event.nativeEvent.layout.height;
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setPinned(tilesEnd.current > 0 && event.nativeEvent.contentOffset.y >= tilesEnd.current);
      trackScroll(event);
    },
  };
}
