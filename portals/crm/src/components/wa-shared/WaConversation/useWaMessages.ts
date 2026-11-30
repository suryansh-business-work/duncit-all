import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import type { QueryWaMessagesArgs } from '@duncit/gql-types';
import { WA_CHAT_PAGE_SIZE, WA_MESSAGES, type WaChatMessage, type WaMessagesData } from '../waOps.gql';

export type WaChatScope = 'DIRECT' | 'GROUPS';

/** Older messages after the ones shown, each once: a message that arrived meanwhile shifts the pages. */
export function mergeOlder(shown: readonly WaChatMessage[], older: readonly WaChatMessage[]): WaChatMessage[] {
  const known = new Set(shown.map((message) => message.id));
  return [...shown, ...older.filter((message) => !known.has(message.id))];
}

/** One person's messages in one scope, newest first from the server, shown oldest first. */
export function useWaMessages(phone: string, scope: WaChatScope) {
  const { data, loading, error, fetchMore, refetch } = useQuery<WaMessagesData, QueryWaMessagesArgs>(WA_MESSAGES, {
    variables: { phone, scope, page: 1, page_size: WA_CHAT_PAGE_SIZE },
    fetchPolicy: 'cache-and-network',
  });
  const items = data?.waMessages.items ?? [];
  const total = data?.waMessages.total ?? 0;

  const loadOlder = useCallback(
    () =>
      fetchMore({
        variables: { page: Math.floor(items.length / WA_CHAT_PAGE_SIZE) + 1 },
        updateQuery: (previous, { fetchMoreResult }) => ({
          waMessages: {
            ...fetchMoreResult.waMessages,
            items: mergeOlder((previous as WaMessagesData).waMessages.items, fetchMoreResult.waMessages.items),
          },
        }),
      }),
    [fetchMore, items.length],
  );

  return {
    messages: [...items].reverse(),
    hasOlder: items.length < total,
    loading: loading && items.length === 0,
    error: items.length === 0 ? error : undefined,
    loadOlder,
    refetch,
  };
}
