import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { SocialChatSubject } from '@duncit/gql-types';
import { Loader } from '@duncit/ui';
import ChatBubble, { type ChatMessage } from './ChatBubble';
import LoadError from './LoadError';
import { SOCIAL_CHAT_HISTORY_THREAD } from './socialChats.gql';

interface Props {
  subject: SocialChatSubject;
  id: string;
  conversationId: string;
  /** Who the chat is with. */
  name: string;
}

/** The messages of the chat that was picked, oldest first. */
export default function ChatThread({ subject, id, conversationId, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery<{ socialChatHistoryThread: ChatMessage[] }>(SOCIAL_CHAT_HISTORY_THREAD, {
    variables: { subject, id, conversation_id: conversationId },
    fetchPolicy: 'cache-and-network',
  });
  const messages = data?.socialChatHistoryThread;
  if (error) return <LoadError error={error} onRetry={refetch} />;
  if (!messages) return <Loader />;
  if (messages.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
        {t('socialChats.threadEmpty')}
      </Typography>
    );
  }
  return (
    <Stack
      spacing={1.25}
      role="log"
      tabIndex={0}
      aria-label={t('socialChats.threadLabel', { vars: { name } })}
      sx={{ maxHeight: 520, overflowY: 'auto', p: 1 }}
      data-testid="social-chat-thread"
    >
      {messages.map((message) => (
        <ChatBubble key={message.id} message={message} name={name} />
      ))}
    </Stack>
  );
}
