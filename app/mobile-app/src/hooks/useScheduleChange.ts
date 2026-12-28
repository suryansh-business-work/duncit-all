import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import type { PodScheduleChange } from '@duncit/utils';

import { useRefreshRegistration } from '@/components/PullToRefresh';
import { AnswerScheduleChangeDocument, MyScheduleChangeDocument } from '@/graphql/schedule-change';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeStore } from '@/stores/me.store';

/** The guest's open choice on a paid pod that moved, and the answer to it. */
export function useScheduleChange(podId: string) {
  const signedIn = useMeStore((s) => Boolean(s.data?.me));
  const [change, setChange] = useState<PodScheduleChange | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refetch = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!signedIn) return undefined;
    let alive = true;
    graphqlRequest<{ myPodScheduleChange: PodScheduleChange | null }, { podId: string }>(
      MyScheduleChangeDocument,
      { podId },
      { auth: true },
    )
      .then((data) => alive && setChange(data.myPodScheduleChange))
      .catch((error: unknown) => logs.mobileApp.warn('schedule-change', 'load', { error }));
    return () => {
      alive = false;
    };
  }, [podId, attempt, signedIn]);

  useRefreshRegistration(refetch);

  const answer = async (changeId: string, accept: boolean): Promise<PodScheduleChange> => {
    const data = await graphqlRequest<
      { answerPodScheduleChange: PodScheduleChange },
      { podId: string; changeId: string; accept: boolean }
    >(AnswerScheduleChangeDocument, { podId, changeId, accept }, { auth: true });
    return data.answerPodScheduleChange;
  };

  return { change, answer };
}
