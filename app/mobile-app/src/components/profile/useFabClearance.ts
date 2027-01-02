import { useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { spacing } from '@duncit/auth-tokens';

/** The button's height and the gap under it. */
export const FAB_SPACE = 48 + spacing.xl;

/**
 * Keeps the profile's floating button off the tabs: while the panel under them
 * starts inside the button's band, the button moves down with it — what mWeb's
 * sticky dock does on its own.
 */
export function useFabClearance() {
  const viewport = useRef(0);
  const panelTop = useRef(0);
  const scrollY = useRef(0);
  const [shift, setShift] = useState(0);

  const place = () => {
    if (!viewport.current) return;
    const under = panelTop.current - scrollY.current - (viewport.current - FAB_SPACE);
    setShift(Math.round(Math.max(0, Math.min(FAB_SPACE, under))));
  };

  return {
    shift,
    onViewport: (event: LayoutChangeEvent) => {
      viewport.current = event.nativeEvent.layout.height;
      place();
    },
    onPanel: (event: LayoutChangeEvent) => {
      panelTop.current = event.nativeEvent.layout.y;
      place();
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = event.nativeEvent.contentOffset.y;
      place();
    },
  };
}
