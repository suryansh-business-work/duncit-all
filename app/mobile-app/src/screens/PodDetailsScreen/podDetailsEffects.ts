import { useEffect, useRef } from 'react';

import { IncrementPodHitsDocument } from '@/graphql/details';
import type { PodDetail } from '@/hooks/useDetails';
import { graphqlRequest } from '@/services/graphql.client';
import { useExploreStore } from '@/stores/explore.store';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Mirror like changes to the Explore feed banner so the two stay in sync
 * (bug 16). Skip the first settled render so we only push real user actions. */
export function useMirrorLikeToExplore(pod: PodDetail | null, liked: boolean, likeCount: number) {
  const didMirrorLike = useRef(false);
  useEffect(() => {
    if (!pod) return;
    if (!didMirrorLike.current) {
      didMirrorLike.current = true;
      return;
    }
    useExploreStore.getState().setLike(pod.id, { liked_by_me: liked, like_count: likeCount });
  }, [pod, liked, likeCount]);
}

/**
 * Count one view each time a pod is opened — the same rule as mWeb, which the
 * app never followed, so pods opened in the app showed fewer views than they
 * had. The token goes along when there is one, so the staff's "who viewed" list
 * names the member; without one the view is counted as anonymous. A failed
 * count is logged, never shown: it must not get between a member and the pod.
 */
export function useCountPodView(podId: string | null | undefined) {
  useEffect(() => {
    if (podId)
      fireAndForget(graphqlRequest(IncrementPodHitsDocument, { id: podId }, { auth: true }));
  }, [podId]);
}
