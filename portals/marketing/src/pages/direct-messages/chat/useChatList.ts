import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useDebouncedValue } from '@duncit/ui';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { isTabHidden } from '../../../lib/visibility';
import { SOCIAL_CONVERSATIONS_TABLE, type SocialConversation } from '../../inbox-page/dm.queries';
import type { SocialInboxView } from '../../inbox-page/queries';
import type { SocialPlatform } from '../../social-accounts-page/queries';
import type { SocialConversationPage } from '../queries';
import { CHAT_POLL_MS } from '../thread/useThread';

/** Which chats the list shows: every one, those with something unread, one's own, or those the AI flagged. */
export type ChatListTab = 'all' | 'unread' | 'mine' | 'flagged';

const VIEW: Record<ChatListTab, SocialInboxView> = { all: 'ALL', unread: 'ALL', mine: 'MINE', flagged: 'FLAGGED' };
const PAGE = 30;
/** The server hands out at most this many rows at once; past it, searching finds the older chats. */
const MOST = 100;
const SEARCH_DELAY_MS = 300;
const NONE: SocialConversation[] = [];

/** A network's chats, latest message first, read again while the tab is looked at. */
export function useChatList(platform: SocialPlatform, tab: ChatListTab, accountId: string) {
  const [search, setSearch] = useState('');
  const [size, setSize] = useState(PAGE);
  const asked = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);
  const filters = [
    { field: 'platform', op: 'eq', value: platform },
    ...(accountId ? [{ field: 'account_id', op: 'eq', value: accountId }] : []),
    ...(tab === 'unread' ? [{ field: 'unread_count', op: 'gte', value: '1' }] : []),
  ];
  const { data, loading, error, refetch } = useQuery<{ socialConversationsTable: SocialConversationPage }>(SOCIAL_CONVERSATIONS_TABLE, {
    variables: { view: VIEW[tab], query: { search: asked || null, page: 1, page_size: size, sort_by: 'last_message_at', sort_dir: 'desc', filters } },
    fetchPolicy: 'cache-and-network',
    pollInterval: CHAT_POLL_MS,
    skipPollAttempt: isTabHidden,
  });
  const page = data?.socialConversationsTable;
  return {
    rows: page?.rows ?? NONE,
    loading: loading && !page,
    error,
    search,
    setSearch,
    /** Set while there are more than are shown and the server can hand more out at once. */
    showMore: page && page.total > page.rows.length && size < MOST ? () => setSize(Math.min(MOST, size + PAGE)) : null,
    reload: () => {
      refetch().catch((err: unknown) => notify(parseApiError(err), 'error'));
    },
  };
}
