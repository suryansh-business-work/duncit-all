import { useCallback, useEffect, useState } from 'react';
import { logs } from '@duncit/logs';
import type { MyAiUsageView } from '@duncit/utils';

import { MobileMyAiUsageDocument, MobileRequestMoreAiUsageDocument } from '@/graphql/ai-usage';
import { graphqlRequest } from '@/services/graphql.client';
import { useRefreshRegistration } from '@/components/PullToRefresh';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Sends a request for more AI usage. Rejects with the server's own message. */
export async function requestMoreAiUsage(input: {
  amount_usd: number;
  reason: string;
}): Promise<void> {
  await graphqlRequest(MobileRequestMoreAiUsageDocument, { input }, { auth: true });
}

/** The member's own AI usage — RN twin of mWeb's AiUsagePage data layer. */
export function useAiUsage() {
  const [usage, setUsage] = useState<MyAiUsageView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const data = await graphqlRequest(MobileMyAiUsageDocument, undefined, { auth: true });
      setUsage(data.myAiUsage as MyAiUsageView);
    } catch (error) {
      logs.mobileApp.warn('ai-usage', 'load', { error });
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fireAndForget(load());
  }, [load]);

  useRefreshRegistration(load);

  return { usage, isLoading, failed, reload: load };
}
