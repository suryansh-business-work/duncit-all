import { forwardRef } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView as RNScrollView,
} from 'react-native';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import {
  TicketMessageBubble,
  type TicketThreadMessage,
} from '@/components/support/TicketMessageBubble';
import { dayLabel, showDaySeparator } from '@/utils/support-chat';
import { RefreshScrollView } from '@/components/PullToRefresh';

interface Props {
  messages: TicketThreadMessage[];
  timeZone: string;
  agentLastReadAt?: string | null;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Auto-follows the newest reply while the thread is pinned to the bottom. */
  onContentSizeChange: () => void;
}

/** The ticket reply thread with day separators and SYSTEM timeline lines (B7/B10). */
export const TicketThread = forwardRef<RNScrollView, Props>(function TicketThread(
  { messages, timeZone, agentLastReadAt, onScroll, onContentSizeChange },
  ref,
) {
  return (
    <RefreshScrollView
      ref={ref}
      flex={1}
      onScroll={onScroll}
      scrollEventThrottle={64}
      contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen, gap: spacing.sm }}
      onContentSizeChange={onContentSizeChange}
    >
      {messages.map((m, i) => (
        <YStack key={m.id} gap={spacing.sm}>
          {showDaySeparator(m.created_at, messages[i - 1]?.created_at, timeZone) && m.created_at ? (
            <Text
              testID={`ticket-day-${m.id}`}
              alignSelf="center"
              fontSize={11}
              fontWeight="600"
              color="$muted"
              textAlign="center"
              backgroundColor="$soft"
              borderRadius={999}
              overflow="hidden"
              paddingHorizontal={spacing.sm}
              paddingVertical={spacing.xs}
            >
              {dayLabel(m.created_at, timeZone)}
            </Text>
          ) : null}
          <TicketMessageBubble message={m} timeZone={timeZone} agentLastReadAt={agentLastReadAt} />
        </YStack>
      ))}
    </RefreshScrollView>
  );
});
