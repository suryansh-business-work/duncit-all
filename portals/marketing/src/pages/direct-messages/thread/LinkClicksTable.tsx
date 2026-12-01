import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { SOCIAL_CHAT_LINK_CLICKS, type SocialChatLinkClick } from '../queries';
import { getLinkClickColumns } from './linkClickColumns';

const getRowId = (row: SocialChatLinkClick) => row.id;

interface Props {
  messageId: string;
  linkId: string;
}

/** Every click on one link of a message: who, when, how many times, from where and on what. */
export default function LinkClicksTable({ messageId, linkId }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<SocialChatLinkClick>(
    client,
    SOCIAL_CHAT_LINK_CLICKS,
    'socialChatLinkClicks',
    { extraVariables: { message_id: messageId, link_id: linkId } },
    [messageId, linkId],
  );
  const columns = useMemo(() => getLinkClickColumns(t), [t]);
  const title = t('marketing.chats.whoClicked');
  return (
    <Stack spacing={0.5}>
      <Typography variant="subtitle2" component="h4">
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {t('marketing.chats.whoClickedHint')}
      </Typography>
      <DuncitTable<SocialChatLinkClick>
        tableId="marketing-chat-link-clicks"
        ariaLabel={title}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('marketing.chats.noClicksYet')}
        searchPlaceholder={t('marketing.shortLinks.searchClicks')}
        defaultSort={{ field: 'clicked_at', dir: 'desc' }}
        defaultPageSize={10}
      />
    </Stack>
  );
}
