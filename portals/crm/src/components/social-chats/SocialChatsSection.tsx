import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { SocialChatMatch, SocialChatSubject } from '@duncit/gql-types';
import { Loader } from '@duncit/ui';
import ChatListItem from './ChatListItem';
import ChatThread from './ChatThread';
import LoadError from './LoadError';
import { personOf } from './socialChatLabels';
import { SOCIAL_CHAT_HISTORY } from './socialChats.gql';

interface Props {
  subject: SocialChatSubject;
  id: string;
}

/**
 * A person's social direct messages, read only: every chat matched to them on
 * the left, the messages of the one picked on the right. Shared by the CRM's
 * lead pages and Admin's user page; the server decides who may read it.
 */
export default function SocialChatsSection({ subject, id }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const { data, error, refetch } = useQuery<{ socialChatHistory: SocialChatMatch[] }>(SOCIAL_CHAT_HISTORY, {
    variables: { subject, id },
    fetchPolicy: 'cache-and-network',
  });
  const chats = data?.socialChatHistory;
  if (error) return <LoadError error={error} onRetry={refetch} />;
  if (!chats) return <Loader />;
  if (chats.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary', py: 4, textAlign: 'center' }} data-testid="social-chats-empty">
        {t('socialChats.empty')}
      </Typography>
    );
  }
  const open = chats.find((chat) => chat.conversation_id === picked);
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} data-testid="social-chats">
      <Stack role="group" aria-label={t('socialChats.listLabel')} sx={{ width: { xs: '100%', md: 340 }, flexShrink: 0 }}>
        {chats.map((chat) => (
          <ChatListItem key={chat.conversation_id} chat={chat} selected={chat === open} onSelect={setPicked} />
        ))}
      </Stack>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {open ? (
          <ChatThread
            key={open.conversation_id}
            subject={subject}
            id={id}
            conversationId={open.conversation_id}
            name={personOf(open) || t('socialChats.unknownPerson')}
          />
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
            {t('socialChats.pick')}
          </Typography>
        )}
      </Box>
    </Stack>
  );
}
