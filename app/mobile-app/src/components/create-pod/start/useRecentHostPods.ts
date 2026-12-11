import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { CreatePodRecentPodsDocument } from '@/graphql/create-pod';
import { graphqlRequest } from '@/services/graphql.client';

export type RecentHostPod = ResultOf<
  typeof CreatePodRecentPodsDocument
>['myHostPodsTable']['rows'][number];

/**
 * The host's latest pods for the Start screen's "Repeat a pod you hosted",
 * read once. A failure is logged and said on screen; the other starts stay
 * open. mWeb twin: the CREATE_POD_RECENT_PODS query in CreatePodStart.
 */
export function useRecentHostPods() {
  const [state, setState] = useState<{ pods: RecentHostPod[]; loading: boolean; failed: boolean }>({
    pods: [],
    loading: true,
    failed: false,
  });
  useEffect(() => {
    let active = true;
    graphqlRequest(CreatePodRecentPodsDocument, undefined, { auth: true })
      .then((data) => {
        if (active) setState({ pods: data.myHostPodsTable.rows, loading: false, failed: false });
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('CreatePodStart', 'recentPods', { error });
        if (active) setState({ pods: [], loading: false, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);
  return state;
}
