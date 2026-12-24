import type { ApolloCache, ApolloClient, Reference, StoreObject } from '@apollo/client';
import { isReference } from '@apollo/client/utilities';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_PORTAL_LOGGER } from './learning';

/** A video just reached completion: its check mark shows in the playlist and the cards without a reload. */
export function markCompleted(cache: ApolloCache, id: string): void {
  const target = cache.identify({ __typename: 'Tutorial', id });
  cache.modify({
    id: target,
    fields: {
      watched_by_me: () => true,
      my_progress: (existing: StoreObject | Reference | null) => (existing && !isReference(existing) ? { ...existing, completed: true } : existing),
    },
  });
}

/** A video was added or edited: every list on show asks the server again and keeps what it shows until the answer is in. */
export function refreshLearningLists(client: Pick<ApolloClient, 'refetchQueries'>): void {
  fireAndForget(client.refetchQueries({ include: 'active' }), LEARNING_PORTAL_LOGGER, 'LearningCache', 'refreshLists');
}
