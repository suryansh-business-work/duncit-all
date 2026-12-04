import { useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';

import { useHomeStore } from '@/stores/home.store';

/**
 * The Home feed's scroll view ref, scrolled back to the top whenever the logo
 * is tapped (the store's nonce goes up). Nothing moves on first mount.
 */
export function useHomeScrollTop() {
  const scrollRef = useRef<ScrollView>(null);
  const scrollTopNonce = useHomeStore((s) => s.scrollTopNonce);
  useEffect(() => {
    if (scrollTopNonce > 0) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [scrollTopNonce]);
  return scrollRef;
}
