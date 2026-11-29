import { useCallback, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { parseApiError } from '@duncit/utils';
import { POD_BANNER_TARGET, type PodBannerTarget } from '../queries';

export type PodTargetState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'found'; target: PodBannerTarget }
  | { status: 'error'; message: string };

/**
 * Finds the pod a banner is for from a link, a short link or an id — the
 * server reads all three, and refuses a pod that is not published and public.
 * Only the newest search may answer, so a slow earlier one cannot overwrite it.
 */
export function usePodTarget() {
  const client = useApolloClient();
  const [state, setState] = useState<PodTargetState>({ status: 'idle' });
  const latest = useRef(0);

  const find = useCallback(
    async (link: string): Promise<PodBannerTarget | null> => {
      const request = ++latest.current;
      setState({ status: 'loading' });
      try {
        const { data } = await client.query<{ podBannerTarget: PodBannerTarget }>({ query: POD_BANNER_TARGET, variables: { link }, fetchPolicy: 'network-only' });
        const target = data?.podBannerTarget ?? null;
        if (request !== latest.current) return null;
        setState(target ? { status: 'found', target } : { status: 'idle' });
        return target;
      } catch (error) {
        if (request === latest.current) setState({ status: 'error', message: parseApiError(error) });
        return null;
      }
    },
    [client],
  );

  const clear = useCallback(() => {
    latest.current += 1;
    setState({ status: 'idle' });
  }, []);

  return { state, find, clear };
}
