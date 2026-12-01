import { useState } from 'react';
import { YStack } from 'tamagui';

import { StateView } from '@/components/StateView';
import { CrmAppSocialChatsDocument } from '@/graphql/socialChats';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { ChatRow } from './ChatRow';
import { ChatThread } from './ChatThread';
import type { ChatSubject } from './chatTypes';

interface Props {
  subject: ChatSubject;
  id: string;
}

/**
 * A person's social direct messages, read only: the portal's Chats section.
 * Every chat matched to them, and the messages of the one that is opened.
 */
export function SocialChats({ subject, id }: Readonly<Props>) {
  const { t } = useTranslation();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppSocialChatsDocument,
    { subject, id },
    { fallbackError: t('socialChats.loadFailed') },
  );
  const chats = data?.socialChatHistory;
  const open = chats?.find((chat) => chat.conversation_id === openId);
  if (open) {
    return <ChatThread subject={subject} id={id} chat={open} onBack={() => setOpenId(null)} />;
  }
  return (
    <YStack gap="$2" testID="social-chats">
      <StateView
        loading={loading && !chats}
        error={error}
        empty={chats?.length === 0 ? t('socialChats.empty') : null}
        onRetry={refetch}
      />
      {chats?.map((chat) => (
        <ChatRow key={chat.conversation_id} chat={chat} onOpen={setOpenId} />
      ))}
    </YStack>
  );
}
