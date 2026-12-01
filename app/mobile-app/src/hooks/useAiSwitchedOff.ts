import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

import { MobileMyAiSwitchedOffDocument } from '@/graphql/ai-usage';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * True when an admin switched AI off for the member — RN twin of
 * useAiSwitchedOff in @duncit/user-context. False until it is known, and when
 * it cannot be read: the server refuses the call either way.
 */
export function useAiSwitchedOff(): boolean {
  const [off, setOff] = useState(false);
  useEffect(() => {
    let mounted = true;
    graphqlRequest(MobileMyAiSwitchedOffDocument, undefined, { auth: true })
      .then((data) => {
        if (mounted) setOff(data.myAiSwitchedOff === true);
      })
      .catch((error: unknown) => logs.mobileApp.warn('ai-usage', 'switchedOff', { error }));
    return () => {
      mounted = false;
    };
  }, []);
  return off;
}
