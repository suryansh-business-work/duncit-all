import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { AGENTS_BOT_NUMBERS, type NumberRow } from '../queries';

const NONE: NumberRow[] = [];

/** A provider's numbers with the bots on each, and whether its bots hear anything at all. */
export function useNumbersOverview(provider: WhatsappBotProvider) {
  const query = useQuery(AGENTS_BOT_NUMBERS, { variables: { provider }, fetchPolicy: 'cache-and-network' });
  const overview = query.data?.whatsappBotNumbers;
  const { refetch: reread } = query;
  const refetch = useCallback(() => fireAndForget(reread(), logs.portal.agents, 'WhatsappBotNumbers', 'refetch'), [reread]);
  return {
    overview,
    rows: overview?.numbers ?? NONE,
    loading: query.loading && !overview,
    error: overview ? undefined : query.error,
    refetch,
  };
}
