import { useCallback, type ReactNode, type RefObject } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { dmPath } from '../../lib/routes';
import InboxAllTable from './all/InboxAllTable';
import type { ActionableComment } from './commentActions';
import type { SocialCommentRemoval } from './comments.queries';
import { COMMENT_CHANNEL } from './copy';
import type { InboxChannel, SocialInboxItem } from './dm.queries';
import InboxTable from './InboxTable';
import { SOCIAL_INBOX_COMMENT, type CommentAccount, type InboxComment, type SocialInboxView } from './queries';
import { useDeleteComment } from './useDeleteComment';

interface Props {
  channel: InboxChannel;
  view: SocialInboxView;
  accounts: readonly CommentAccount[];
  /** Whether this person may take comments down. */
  canDelete: boolean;
  onOpenComment: (comment: InboxComment) => void;
  /** After a comment was taken down from its row: the queue and the counts read again. */
  onDeleted: () => void;
  refetchRef: RefObject<(() => void) | null>;
  toolbarActions: ReactNode;
}

/** The queue for the tab the URL names: everything, comments, or Threads replies. */
export default function InboxChannelPanel({ channel, view, accounts, canDelete, onOpenComment, onDeleted, refetchRef, toolbarActions }: Readonly<Props>) {
  const client = useApolloClient();
  const navigate = useNavigate();
  const { remove } = useDeleteComment(onDeleted);
  const onDelete = useCallback(
    (comment: ActionableComment, how: SocialCommentRemoval) => {
      remove({ id: comment.id, platform: comment.platform, how }).catch((error: unknown) => notify(parseApiError(error), 'error'));
    },
    [remove]
  );

  // A row of the All tab is a conversation (opened in its network's chat) or a comment (read in full, then opened in its drawer).
  const openItem = useCallback(
    (item: SocialInboxItem) => {
      if (item.kind === 'DM') {
        navigate(dmPath(item.platform, item.id));
        return;
      }
      client.query<{ socialInboxComment: InboxComment }>({ query: SOCIAL_INBOX_COMMENT, variables: { id: item.id }, fetchPolicy: 'network-only' }).then(
        ({ data }) => {
          if (data?.socialInboxComment) onOpenComment(data.socialInboxComment);
        },
        (err: unknown) => notify(parseApiError(err), 'error')
      );
    },
    [client, navigate, onOpenComment]
  );

  const shared = { view, accounts, canDelete, onDelete, refetchRef, toolbarActions };
  if (channel === 'all') return <InboxAllTable {...shared} onOpen={openItem} />;
  return <InboxTable {...shared} channel={COMMENT_CHANNEL[channel]} onOpen={onOpenComment} />;
}
