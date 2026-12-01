import { useMemo, type ReactNode, type RefObject } from 'react';
import { Chip } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import { ClampedText } from '../../social-accounts-page/SocialCells';
import { commentActionsColumn, type ActionableComment } from '../commentActions';
import type { SocialCommentRemoval } from '../comments.queries';
import { ITEM_KIND_LABEL } from '../copy';
import { assigneeColumn, automationColumn, networkColumn, sentimentColumn, statusColumn } from '../inboxColumnKit';
import { SOCIAL_INBOX_ITEMS_TABLE, type SocialInboxItem } from '../dm.queries';
import InboxQueueTable from '../InboxQueueTable';
import type { CommentAccount, SocialInboxView } from '../queries';

const getRowId = (row: SocialInboxItem) => `${row.kind}-${row.id}`;
/** A DM is answered in its chat, so it is not a comment here. */
const commentOf = (row: SocialInboxItem) => (row.kind === 'DM' ? null : row);

/** One row per comment, Threads reply or conversation: what kind, who, what, where it stands. Search only — the mix has no common filters. */
export function getAllColumns(t: Translate, actions: DuncitColumn<SocialInboxItem>): DuncitColumn<SocialInboxItem>[] {
  const fixed = { sortable: false, filterable: false } as const;
  const noFilter = { filterable: false };
  return [
    {
      field: 'kind',
      headerName: t('marketing.inbox.colKind'),
      type: 'text',
      width: 140,
      ...fixed,
      cellRenderer: (row) => <Chip size="small" variant="outlined" label={t(ITEM_KIND_LABEL[row.kind])} />,
      valueGetter: (row) => t(ITEM_KIND_LABEL[row.kind]),
    },
    {
      field: 'text',
      headerName: t('marketing.inbox.colMessage'),
      type: 'text',
      flex: 1,
      minWidth: 260,
      ...fixed,
      cellRenderer: (row) => <ClampedText text={row.text} secondary={row.author || t('marketing.inbox.unknownAuthor')} />,
      valueGetter: (row) => row.text,
    },
    sentimentColumn<SocialInboxItem>(t, noFilter),
    automationColumn<SocialInboxItem>(t, noFilter),
    networkColumn<SocialInboxItem>(t, undefined, noFilter),
    { field: 'account_name', headerName: t('marketing.inbox.colAccount'), type: 'text', minWidth: 160, ...fixed, valueGetter: (row) => row.account_name },
    statusColumn<SocialInboxItem>(t, noFilter),
    assigneeColumn<SocialInboxItem>(t, 'assigned_name'),
    dateColumn<SocialInboxItem>({ field: 'at', headerName: t('marketing.inbox.colLastAt'), hide: false, width: 170, sortable: false, filterable: false }),
    actions,
  ];
}

interface Props {
  view: SocialInboxView;
  accounts: readonly CommentAccount[];
  /** Whether this person may take comments down. */
  canDelete: boolean;
  onOpen: (row: SocialInboxItem) => void;
  onDelete: (comment: ActionableComment, how: SocialCommentRemoval) => void;
  refetchRef: RefObject<(() => void) | null>;
  toolbarActions?: ReactNode;
}

/** The All tab: comments, Threads replies and DMs in one queue, newest first; a row opens the comment or the conversation. */
export default function InboxAllTable({ view, accounts, canDelete, onOpen, onDelete, refetchRef, toolbarActions }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo(
    () => getAllColumns(t, commentActionsColumn<SocialInboxItem>({ accounts, canDelete, commentOf, onReply: onOpen, onDelete }, t)),
    [accounts, canDelete, onOpen, onDelete, t]
  );
  return (
    <InboxQueueTable<SocialInboxItem>
      query={SOCIAL_INBOX_ITEMS_TABLE}
      field="socialInboxItemsTable"
      variables={{ view }}
      tableId="marketing-inbox-all"
      ariaLabel={t('marketing.inbox.allTableLabel')}
      emptyText={t('marketing.inbox.allEmpty')}
      searchPlaceholder={t('marketing.inbox.allSearch')}
      columns={columns}
      getRowId={getRowId}
      onOpen={onOpen}
      refetchRef={refetchRef}
      toolbarActions={toolbarActions}
    />
  );
}
