import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import {
  registerTrackedView,
  scheduleExposureMeasure,
  unregisterTrackedView,
} from '@/services/product-analytics';

interface TrackedViewProps {
  /** Unique on the screen, e.g. `pod-<id>` — what the Analytics console names it by. */
  trackId: string;
  entityType?: string;
  entityId?: string;
  listPosition?: number;
  /** A business event beside element_presented, e.g. `pod_presented`. */
  presentedEvent?: string;
  /** A business event beside element_viewed, e.g. `pod_viewed`. */
  viewedEvent?: string;
  children: ReactNode;
}

/**
 * A component the clickstream counts exposure for — the native twin of mWeb's
 * `data-track-id` marker: presented when it mounts, then impression, viewed
 * and hidden as it scrolls in and out of view (measured on layout and on the
 * scroll of a container using `useClickstreamScroll`). Adds no layout of its
 * own beyond the wrapping box.
 */
export function TrackedView({
  trackId,
  entityType,
  entityId,
  listPosition,
  presentedEvent,
  viewedEvent,
  children,
}: Readonly<TrackedViewProps>) {
  const ref = useRef<View>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    registerTrackedView(trackId, {
      node,
      entity: {
        ...(entityType ? { entity_type: entityType } : {}),
        ...(entityId ? { entity_id: entityId } : {}),
        ...(listPosition === undefined ? {} : { list_position: listPosition }),
      },
      presentedEvent,
      viewedEvent,
    });
    return () => unregisterTrackedView(trackId);
  }, [trackId, entityType, entityId, listPosition, presentedEvent, viewedEvent]);
  return (
    <View
      ref={ref}
      collapsable={false}
      onLayout={scheduleExposureMeasure}
      testID={`tracked-${trackId}`}
    >
      {children}
    </View>
  );
}
