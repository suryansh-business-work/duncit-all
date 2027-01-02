import { createContext, useCallback, useContext, type ReactNode } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { useBottomBarStore } from '@/stores/bottom-bar.store';

type ScrollHandler = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;

const BarScrollContext = createContext(false);

/**
 * The bottom menu follows the scroll of the page inside: away on the way down,
 * back on the way up. `on` is false for a tab whose own content is laid out
 * against the menu (the cart's pay bar, Explore's reels). Changing tab brings
 * the menu back (see `BottomNav`).
 */
export function BarScrollProvider({
  on,
  children,
}: Readonly<{ on: boolean; children: ReactNode }>) {
  return <BarScrollContext.Provider value={on}>{children}</BarScrollContext.Provider>;
}

/** Wraps a vertical list's own `onScroll` so the bottom menu hears it too; the handler itself where nothing follows. */
export function useBarScroll(onScroll?: ScrollHandler | null): ScrollHandler | undefined {
  const on = useContext(BarScrollContext);
  const scrolled = useBottomBarStore((s) => s.scrolled);
  const both = useCallback<ScrollHandler>(
    (event) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      scrolled(contentOffset.y, contentSize.height - layoutMeasurement.height);
      onScroll?.(event);
    },
    [onScroll, scrolled],
  );
  return on ? both : (onScroll ?? undefined);
}
