import { CLICKSTREAM_EVENTS } from '@duncit/user-core';

/**
 * A pod card's exposure props for TrackedView: `pod_presented` beside
 * element_presented, `pod_viewed` beside element_viewed, with the pod and its
 * place in the list. `scope` names the list, so a pod shown in two rails is
 * two tracked views.
 */
export const podExposure = (scope: string, podId: string, index: number) => ({
  trackId: `${scope}-pod-${podId}`,
  entityType: 'pod',
  entityId: podId,
  listPosition: index,
  presentedEvent: CLICKSTREAM_EVENTS.podPresented,
  viewedEvent: CLICKSTREAM_EVENTS.podViewed,
});
