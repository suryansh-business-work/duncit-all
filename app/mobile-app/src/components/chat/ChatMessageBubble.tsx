import { Text, XStack, YStack } from 'tamagui';
import { chatBubbleCorners, type ChatGroupEdges } from '@duncit/utils';

import type { ChatMessage } from '@/hooks/useChat';
import { formatMessageTime } from '@/utils/chat';
import { useTranslation } from '@/hooks/useTranslation';
import { ChatAvatar, ChatAvatarGap } from '@/components/chat/ChatAvatar';
import { BubbleBody } from '@/components/chat/ChatBubbleBody';
import { ChatLineMeta, type LineInk } from '@/components/chat/ChatLineMeta';
import { ChatReactionRow } from '@/components/chat/ChatReactionRow';
import { ChatMessageQuote } from '@/components/chat/ChatMessageQuote';
import { SwipeToReply } from '@/components/chat/SwipeToReply';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  mine: boolean;
  /** Long-press handler: opens this message's actions (react, reply, delete, report). */
  onReact?: (messageId: string) => void;
  /** Swipe right: answer this message. Absent when replying is not possible. */
  onReply?: (messageId: string) => void;
  /** A reply's quote was tapped: show the original. */
  onJumpTo?: (messageId: string) => void;
  /** A highlighted @mention was tapped. */
  onOpenProfile?: (userId: string) => void;
  /** When it was sent, written out by the thread (a venue chat names the date too); its HH:mm when omitted. */
  timeLabel?: string;
  /** Its author changed it after sending. */
  edited?: boolean;
  /** The reader, whose own reactions are drawn picked. */
  viewerId?: string | null;
  /** Tapping a reaction chip toggles the reader's reaction. Absent: the chips only show. */
  onToggleReaction?: (emoji: string) => void;
  /** Where the line sits in its sender's run; a line on its own when omitted. */
  edges?: ChatGroupEdges;
}

/** The bubble's alignment and colours for each side of the conversation. */
interface BubbleTone {
  justify: 'flex-end' | 'flex-start';
  ink: LineInk;
  /** Faded white on the red fill fails 4.5:1, so the time is solid there. */
  metaInk: LineInk;
  fill: '$primary' | '$surface';
  border: '$primary' | '$cardBorder';
}

const MINE_TONE: BubbleTone = {
  justify: 'flex-end',
  ink: '$onPrimary',
  metaInk: '$onPrimary',
  fill: '$primary',
  border: '$primary',
};

const THEIRS_TONE: BubbleTone = {
  justify: 'flex-start',
  ink: '$color',
  metaInk: '$muted',
  fill: '$surface',
  border: '$cardBorder',
};

const ALONE: ChatGroupEdges = { first: true, last: true };

/** The face beside someone else's bubble: shown at the end of their run, held open above it. */
function Lead({ message, last }: Readonly<{ message: ChatMessage; last: boolean }>) {
  if (!last) return <ChatAvatarGap />;
  return <ChatAvatar name={message.user_name || '?'} photo={message.user_photo} />;
}

/** A single chat bubble: author, text/image and time, with its reactions
 * overlapping the foot. Right-aligned and tinted for my own messages; others
 * carry a face at the end of their run. Long-press opens the reaction picker. */
export function ChatMessageBubble({
  message,
  mine,
  onReact,
  onReply,
  onJumpTo,
  onOpenProfile,
  timeLabel,
  edited = false,
  viewerId,
  onToggleReaction,
  edges = ALONE,
}: Readonly<ChatMessageBubbleProps>) {
  const { t } = useTranslation();
  const time = timeLabel ?? formatMessageTime(message.createdAt);
  const tone = mine ? MINE_TONE : THEIRS_TONE;
  const { ink, metaInk } = tone;
  const corners = chatBubbleCorners(mine, edges);
  // One spoken line per message: who, what and when — never a bare "Chat message".
  const spoken = [message.user_name, message.text, time].filter(Boolean).join(', ');

  const quote = message.deleted ? null : message.reply_to;

  return (
    <SwipeToReply onReply={onReply && !message.deleted ? () => onReply(message.id) : undefined}>
      <XStack justifyContent={tone.justify} alignItems="flex-end" gap={8} paddingHorizontal={12}>
        {mine ? null : <Lead message={message} last={edges.last} />}
        <YStack maxWidth="78%" alignItems={tone.justify}>
          <YStack
            testID={`chat-message-${message.id}`}
            role="button"
            aria-label={`${t('mweb.chat.chatMessage')}: ${spoken}`}
            tabIndex={0}
            onLongPress={onReact ? () => onReact(message.id) : undefined}
            pressStyle={onReact ? { opacity: 0.85 } : undefined}
            gap={4}
            paddingHorizontal={12}
            paddingVertical={8}
            borderTopLeftRadius={corners.topLeft}
            borderTopRightRadius={corners.topRight}
            borderBottomLeftRadius={corners.bottomLeft}
            borderBottomRightRadius={corners.bottomRight}
            borderWidth={1}
            backgroundColor={tone.fill}
            borderColor={tone.border}
          >
            {!mine && edges.first && message.user_name ? (
              <Text fontSize={12} fontWeight="700" color="$accent">
                {message.user_name}
              </Text>
            ) : null}

            {quote ? (
              <ChatMessageQuote quote={quote} mine={mine} onJump={(id) => onJumpTo?.(id)} />
            ) : null}
            <BubbleBody
              message={message}
              mine={mine}
              ink={ink}
              imageLabel={t('mweb.chatRoom.image')}
              onOpenProfile={onOpenProfile}
            />
            <ChatLineMeta
              messageId={message.id}
              time={time}
              edited={edited && !message.deleted}
              metaInk={metaInk}
            />
          </YStack>
          {/* Outside the bubble's button, so a chip is never a control inside a control. */}
          <XStack marginTop={-6} paddingHorizontal={8}>
            <ChatReactionRow
              messageId={message.id}
              reactions={message.reactions}
              viewerId={viewerId}
              onToggleReaction={message.deleted ? undefined : onToggleReaction}
            />
          </XStack>
        </YStack>
      </XStack>
    </SwipeToReply>
  );
}
