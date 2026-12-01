import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { LeadAvatar } from '@/components/LeadAvatar';
import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { LABEL_VIEW, MATCH_KEY, NETWORK, personOf, type Chat } from './chatTypes';

/** "Score 82 · Hot lead"; nothing until the AI has read the chat. */
function ScoreChip({ chat }: Readonly<{ chat: Chat }>) {
  const { t } = useTranslation();
  if (typeof chat.chat_score !== 'number') return null;
  const score = String(chat.chat_score);
  if (!chat.chat_label)
    return <ToneChip label={t('socialChats.scoreOnly', { vars: { score } })} tone="default" />;
  const view = LABEL_VIEW[chat.chat_label];
  return (
    <ToneChip
      label={t('socialChats.score', { vars: { score, label: t(view.key) } })}
      tone={view.tone}
    />
  );
}

interface Props {
  chat: Chat;
  onOpen: (conversationId: string) => void;
}

/** One chat: who, on which network and account, the last message, its score and what matched it to this person. */
export function ChatRow({ chat, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const name = personOf(chat) || t('socialChats.unknownPerson');
  const { username, avatar_url } = chat.participant;
  const network = NETWORK[chat.platform];
  const when = displayDateTime(chat.last_message_at);
  return (
    <XStack
      {...SURFACE}
      role="button"
      aria-label={t('socialChats.threadLabel', { vars: { name } })}
      onPress={() => onOpen(chat.conversation_id)}
      gap="$3"
      testID={`social-chat-${chat.conversation_id}`}
    >
      <LeadAvatar name={name} photo={avatar_url} />
      <YStack flex={1} gap="$1">
        <Text fontWeight="700" numberOfLines={1}>
          {name}
        </Text>
        <XStack gap="$1" alignItems="center">
          <MaterialIcons
            name={network.icon}
            size={14}
            color={theme.muted?.val}
            accessibilityElementsHidden
          />
          <Text color="$muted" fontSize="$2" flexShrink={1} numberOfLines={1}>
            {t('socialChats.onAccount', {
              vars: { network: t(network.key), account: chat.account_name },
            })}
          </Text>
        </XStack>
        {username ? (
          <Text color="$muted" fontSize="$2">
            @{username}
          </Text>
        ) : null}
        <Text numberOfLines={2}>{chat.last_message_text || t('socialChats.noMessage')}</Text>
        {when ? (
          <Text color="$muted" fontSize="$2">
            {when}
          </Text>
        ) : null}
        <XStack gap="$2" flexWrap="wrap" alignItems="center">
          <ScoreChip chat={chat} />
          <Text color="$muted" fontSize="$2">
            {t('socialChats.matchedOn')}
          </Text>
          {chat.mapped ? <ToneChip label={t('socialChats.matchMapped')} tone="success" /> : null}
          {chat.matched_on.map((field) => (
            <ToneChip key={field} label={t(MATCH_KEY[field])} tone="default" />
          ))}
        </XStack>
        {chat.chat_score_reason ? (
          <Text color="$muted" fontSize="$2">
            {chat.chat_score_reason}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}
