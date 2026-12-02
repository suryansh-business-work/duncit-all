import { useCallback, useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { createScrollTracker, type ClickstreamMicro, type ScrollEvent } from '@duncit/user-core';

import {
  clickstreamFeature,
  scheduleExposureMeasure,
  trackProductEvent,
} from '@/services/product-analytics';

/**
 * A scroll container's clickstream: scroll started / ended (direction, depth,
 * maximum depth, speed) while the Scroll Tracking switch is on, and a fresh
 * exposure measurement of the tracked views inside it. Handled at most once
 * per 120 ms whatever the container's own scrollEventThrottle; nothing is sent
 * per frame. Twin of mWeb's page scroll tracking, per container.
 */

const SCROLL_THROTTLE_MS = 120;

/** Only the fields AppEventInput knows (GraphQL refuses any other), nulls left out; sideways in left/right. */
export function scrollMicro(event: ScrollEvent, horizontal: boolean): ClickstreamMicro {
  const direction =
    horizontal && event.scroll_direction
      ? ({ down: 'right', up: 'left' } as const)[event.scroll_direction]
      : event.scroll_direction;
  return {
    scroll_container: event.container,
    scroll_y: event.scroll_y,
    scroll_depth: event.scroll_depth,
    max_scroll_depth: event.max_scroll_depth,
    ...(event.scroll_velocity === null ? {} : { scroll_velocity: event.scroll_velocity }),
    ...(direction ? { scroll_direction: direction } : {}),
  };
}

export function useClickstreamScroll(
  container: string,
  horizontal = false,
): (event: NativeSyntheticEvent<NativeScrollEvent>) => void {
  const tracker = useRef<ReturnType<typeof createScrollTracker> | null>(null);
  const last = useRef(0);
  useEffect(() => () => tracker.current?.stop(), []);
  return useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const at = Date.now();
      if (at - last.current < SCROLL_THROTTLE_MS) return;
      last.current = at;
      scheduleExposureMeasure();
      if (!clickstreamFeature('scroll')) return;
      tracker.current ??= createScrollTracker({
        container,
        emit: (scroll) =>
          trackProductEvent(scroll.name, {
            micro: scrollMicro(scroll, horizontal),
            properties: scroll.section ? { section: scroll.section } : undefined,
          }),
      });
      const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
      if (horizontal)
        tracker.current.position(contentOffset.x, layoutMeasurement.width, contentSize.width);
      else tracker.current.position(contentOffset.y, layoutMeasurement.height, contentSize.height);
    },
    [container, horizontal],
  );
}
