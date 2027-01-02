import { useState } from 'react';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { reactionGroups, type ReactionGroup } from '@duncit/utils';

import { ChatEntrance } from '@/components/chat/ChatEntrance';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  messageId: string;
  /** One row per member per emoji (`PodMessage.reactions`). */
  reactions?: readonly { user_id: string; emoji: string }[] | null;
  /** The reader: their own reaction is drawn picked. */
  viewerId?: string | null;
  /** Tapping a chip adds the reader's reaction with that emoji, or takes it back. Absent: chips only show. */
  onToggleReaction?: (emoji: string) => void;
}

/** One emoji's chip: how many reacted with it, picked when the reader is one of them. */
function ReactionChip({
  group,
  messageId,
  onToggle,
}: Readonly<{ group: ReactionGroup; messageId: string; onToggle?: (emoji: string) => void }>) {
  const { t } = useTranslation();
  const count = t('availability.offers.chat.reactionCount', {
    vars: { emoji: group.emoji, count: group.count },
  });
  const label = (
    <Text fontSize={12} fontWeight={group.mine ? '700' : '400'} color="$color">
      {count}
    </Text>
  );
  const look = {
    testID: `reaction-${messageId}-${group.emoji}`,
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: group.mine ? '$primary' : '$borderColor',
    backgroundColor: group.mine ? '$soft' : '$surface',
  } as const;
  if (!onToggle) return <XStack {...look}>{label}</XStack>;

  const toggle = t('availability.offers.chat.reactWith', { vars: { emoji: group.emoji } });
  return (
    <XStack
      {...look}
      // A toggle: checked while the reader's own reaction is on it (WAI-ARIA has no pressed state in RN).
      role="checkbox"
      tabIndex={0}
      hitSlop={6}
      aria-label={`${count}, ${toggle}`}
      aria-checked={group.mine}
      onPress={() => onToggle(group.emoji)}
      pressStyle={PRESS_STYLE.inline}
    >
      {label}
    </XStack>
  );
}

/** A line's reactions as one chip per emoji; one added while it is on screen pops in. */
export function ChatReactionRow({
  messageId,
  reactions,
  viewerId,
  onToggleReaction,
}: Readonly<Props>) {
  const groups = reactionGroups(reactions, viewerId);
  const [opening] = useState(() => new Set(groups.map((group) => group.emoji)));
  if (groups.length === 0) return null;

  return (
    <XStack gap={8} flexWrap="wrap">
      {groups.map((group) => {
        const chip = (
          <ReactionChip group={group} messageId={messageId} onToggle={onToggleReaction} />
        );
        return opening.has(group.emoji) ? (
          <XStack key={group.emoji}>{chip}</XStack>
        ) : (
          <ChatEntrance key={group.emoji} kind="pop">
            {chip}
          </ChatEntrance>
        );
      })}
    </XStack>
  );
}
