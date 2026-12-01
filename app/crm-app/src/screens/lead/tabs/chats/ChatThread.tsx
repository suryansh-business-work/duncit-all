import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { CrmAppSocialChatThreadDocument } from '@/graphql/socialChats';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { ChatMessageBubble } from './ChatMessageBubble';
import { personOf, type Chat, type ChatSubject } from './chatTypes';

interface Props {
  subject: ChatSubject;
  id: string;
  chat: Chat;
  onBack: () => void;
}

/** The messages of the chat that was opened, oldest first, with the way back to every chat. */
export function ChatThread({ subject, id, chat, onBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = personOf(chat) || t('socialChats.unknownPerson');
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppSocialChatThreadDocument,
    { subject, id, conversation_id: chat.conversation_id },
    { fallbackError: t('socialChats.loadFailed') },
  );
  const messages = data?.socialChatHistoryThread;
  return (
    <YStack gap="$2" testID="social-chat-thread">
      <DuncitButton
        label={t('socialChats.back')}
        onPress={onBack}
        variant="ghost"
        size="sm"
        testID="social-chat-back"
      />
      <Text fontWeight="800" fontSize="$5" role="heading">
        {t('socialChats.threadLabel', { vars: { name } })}
      </Text>
      <StateView
        loading={loading && !messages}
        error={error}
        empty={messages?.length === 0 ? t('socialChats.threadEmpty') : null}
        onRetry={refetch}
      />
      {messages?.map((message) => (
        <ChatMessageBubble key={message.id} message={message} name={name} />
      ))}
    </YStack>
  );
}
