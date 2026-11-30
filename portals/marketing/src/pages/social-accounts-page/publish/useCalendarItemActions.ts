import { useCallback, useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { SOCIAL_SCHEDULED_POST, type SocialCalendarItem, type SocialScheduledPost } from '../publish.queries';
import { usePublishActions } from './usePublishActions';

/** What the menu beside a Duncit entry on the calendar can do with it. */
export interface CalendarItemActions {
  /** Load the whole post — the entry carries only a summary — and open it in the composer. */
  edit: (item: SocialCalendarItem) => Promise<void>;
  /** Ask, delete and refresh the calendar and lists; true once it is gone. */
  remove: (item: SocialCalendarItem) => Promise<boolean>;
}

/**
 * Edit and Delete for the calendar's own posts, made once for the whole
 * calendar rather than per entry. Edit reads the post fresh from the server,
 * so the composer never opens on a copy someone else has since changed.
 */
export function useCalendarItemActions(onEdit: (post: SocialScheduledPost) => void): CalendarItemActions {
  const client = useApolloClient();
  const { remove } = usePublishActions();

  const edit = useCallback(
    async (item: SocialCalendarItem) => {
      try {
        const { data } = await client.query<{ socialScheduledPost: SocialScheduledPost }>({
          query: SOCIAL_SCHEDULED_POST,
          variables: { id: item.id },
          fetchPolicy: 'network-only',
        });
        if (data?.socialScheduledPost) onEdit(data.socialScheduledPost);
      } catch (error) {
        notify(parseApiError(error), 'error');
      }
    },
    [client, onEdit]
  );

  return useMemo(() => ({ edit, remove }), [edit, remove]);
}
