import { useEffect, useRef } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { isTabHidden } from '../../../lib/visibility';
import { MARK_SOCIAL_CONVERSATION_READ, SOCIAL_CONVERSATION, type SocialConversationThread } from '../../inbox-page/dm.queries';

/** How often the open chat and the list read again while the tab is looked at. */
export const CHAT_POLL_MS = 15_000;

/** One chat, read again while it is looked at; what arrived unread is marked read once per message. */
export function useThread(id: string, onChanged: () => void) {
  const { data, loading, error, refetch } = useQuery<{ socialConversation: SocialConversationThread }>(SOCIAL_CONVERSATION, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
    pollInterval: CHAT_POLL_MS,
    skipPollAttempt: isTabHidden,
  });
  const [markRead] = useMutation(MARK_SOCIAL_CONVERSATION_READ);
  const thread = data?.socialConversation;
  const conversation = thread?.conversation;
  const readUpTo = useRef('');
  const unread = conversation ? `${conversation.id}@${conversation.last_message_at}` : '';
  const hasUnread = (conversation?.unread_count ?? 0) > 0;

  useEffect(() => {
    if (!hasUnread || readUpTo.current === unread) return;
    readUpTo.current = unread;
    markRead({ variables: { id } }).then(onChanged, (err: unknown) => notify(parseApiError(err), 'error'));
  }, [hasUnread, unread, id, markRead, onChanged]);

  const reload = () => {
    onChanged();
    refetch().catch((err: unknown) => notify(parseApiError(err), 'error'));
  };
  return { thread, loading: loading && !thread, error, reload };
}
