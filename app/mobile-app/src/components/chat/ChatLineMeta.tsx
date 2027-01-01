import { Text, YStack } from 'tamagui';

import { ChatReactionRow } from '@/components/chat/ChatReactionRow';
import { useTranslation } from '@/hooks/useTranslation';

/** Foreground text colour of the line it sits under — tinted for the reader's own bubble. */
export type LineInk = '$onPrimary' | '$color' | '$muted';

interface Props {
  messageId: string;
  /** Reactions drawn with the time (an offer card); a bubble draws its own under itself. */
  reactions?: readonly { user_id: string; emoji: string }[] | null;
  /** When it was sent, already written out; nothing shows without it. */
  time: string;
  /** Its author changed it after sending. */
  edited?: boolean;
  /** The time's colour — solid on a tinted bubble, where a faded one fails 4.5:1. */
  metaInk: LineInk;
  /** The reader: their own reaction is drawn picked. */
  viewerId?: string | null;
  /** Tapping a chip adds the reader's reaction with that emoji, or takes it back. Absent: chips only show. */
  onToggleReaction?: (emoji: string) => void;
}

/**
 * What sits at the foot of every chat line, bubble or offer card alike: when it
 * was sent and whether it was edited — with, on a card, its reaction chips.
 */
export function ChatLineMeta({
  messageId,
  reactions,
  time,
  edited = false,
  metaInk,
  viewerId,
  onToggleReaction,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const stamp = [time, edited ? t('mweb.chatRoom.edited') : ''].filter(Boolean).join(' · ');

  return (
    <YStack gap={4}>
      <ChatReactionRow
        messageId={messageId}
        reactions={reactions}
        viewerId={viewerId}
        onToggleReaction={onToggleReaction}
      />
      {stamp ? (
        <Text
          testID={`chat-line-time-${messageId}`}
          fontSize={10}
          alignSelf="flex-end"
          color={metaInk}
        >
          {stamp}
        </Text>
      ) : null}
    </YStack>
  );
}
