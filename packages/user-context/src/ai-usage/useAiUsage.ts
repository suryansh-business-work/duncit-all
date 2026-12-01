import { useCallback } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import type { AiUsageRequestInput, MyAiUsageView } from '@duncit/utils';
import { MY_AI_SWITCHED_OFF, MY_AI_USAGE, REQUEST_MORE_AI_USAGE } from './queries';

export interface MyAiUsageState {
  usage: MyAiUsageView | undefined;
  loading: boolean;
  /** Reads it again. A retry that fails again is shown by `usage` staying empty. */
  retry: () => void;
}

/** The signed-in person's own AI usage — the read behind mWeb's AI usage page and the portals' profile tab. */
export function useMyAiUsage(): MyAiUsageState {
  const { data, loading, refetch } = useQuery(MY_AI_USAGE, { fetchPolicy: 'cache-and-network' });
  const retry = useCallback(() => {
    refetch().catch(() => undefined);
  }, [refetch]);
  return { usage: data?.myAiUsage, loading, retry };
}

/** True when AI is switched off for the person. False until it is known: the server refuses the call either way. */
export function useAiSwitchedOff(): boolean {
  const { data } = useQuery(MY_AI_SWITCHED_OFF, { fetchPolicy: 'cache-and-network' });
  return data?.myAiSwitchedOff === true;
}

/** Sends a request for more AI usage, and reads the person's usage again so the page shows it waiting. */
export function useRequestAiUsage(): (input: AiUsageRequestInput) => Promise<void> {
  const [send] = useMutation(REQUEST_MORE_AI_USAGE, { refetchQueries: [{ query: MY_AI_USAGE }] });
  return useCallback(
    async (input: AiUsageRequestInput) => {
      await send({ variables: { input } });
    },
    [send],
  );
}
