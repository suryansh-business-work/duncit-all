import { useCallback, useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { SOCIAL_SCHEDULED_POST, type SocialScheduledPost } from '../publish.queries';
import type { ComposerRequest } from '../publish/ComposerDialog';
import type { PostRef } from './queries';

/**
 * Opens a Duncit post in the composer, to be edited or copied. The post is
 * read fresh from the server each time: an entry on the calendar carries only
 * a summary, and the composer must never open on a copy someone has changed.
 */
export function usePostOpener(onCompose: (request: ComposerRequest) => void) {
  const client = useApolloClient();

  const open = useCallback(
    async (ref: PostRef, requestOf: (post: SocialScheduledPost) => ComposerRequest) => {
      try {
        const { data } = await client.query<{ socialScheduledPost: SocialScheduledPost }>({
          query: SOCIAL_SCHEDULED_POST,
          variables: { id: ref.id },
          fetchPolicy: 'network-only',
        });
        if (data?.socialScheduledPost) onCompose(requestOf(data.socialScheduledPost));
      } catch (error) {
        notify(parseApiError(error), 'error');
      }
    },
    [client, onCompose]
  );

  return useMemo(
    () => ({
      edit: (ref: PostRef) => open(ref, (post) => ({ post })),
      duplicate: (ref: PostRef) => open(ref, (copyOf) => ({ copyOf })),
      editWithText: (ref: PostRef, text: string) => open(ref, (post) => ({ post, text })),
    }),
    [open]
  );
}
