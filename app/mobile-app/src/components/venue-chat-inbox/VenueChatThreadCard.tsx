import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ChatRoomAvatar } from '@/components/chat/ChatRoomAvatar';
import { ChatUnreadBadge } from '@/components/chat/ChatUnreadBadge';
import type { VenueChatThreadItem } from '@/hooks/useVenueChatThreads';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formatDateTime } from '@/utils/date-format';

/** The newest line as the row reads it: the text, "Photo", or "No messages yet". */
function previewOf(row: VenueChatThreadItem, t: ReturnType<typeof useTranslation>['t']) {
  if (row.last_message_is_photo) return t('mweb.venueChat.photo');
  return row.last_message || t('mweb.venueChat.noMessagesYet');
}

/** One venue chat, a row of the inbox card — the host's photo and name, the pod
 * with its newest line, its time and the unread count. A host not on record
 * leaves the pod to name the row. mWeb twin: @duncit/ui VenueChatThreadList. */
export function VenueChatThreadCard({
  row,
  onPress,
}: Readonly<{ row: VenueChatThreadItem; onPress: () => void }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const unread = row.unread_count > 0;
  const title = row.host_name || row.pod_title;
  const line = [row.host_name ? row.pod_title : '', previewOf(row, t)].filter(Boolean).join(' · ');
  return (
    <XStack
      testID={`venue-chat-thread-${row.pod_id}`}
      role="button"
      tabIndex={0}
      aria-label={[row.host_name, row.pod_title].filter(Boolean).join(', ')}
      onPress={onPress}
      alignItems="center"
      gap={12}
      padding={12}
      pressStyle={PRESS_STYLE.row}
    >
      <ChatRoomAvatar coverUrl={row.host_photo} fallbackIcon="forum" />
      <YStack flex={1} gap={4}>
        <Text fontSize={15} fontWeight={unread ? '700' : '600'} color="$color" numberOfLines={1}>
          {title}
        </Text>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {line}
        </Text>
      </YStack>
      <YStack alignItems="flex-end" gap={4}>
        {row.last_message_at ? (
          <Text fontSize={11} color="$muted">
            {formatDateTime(row.last_message_at)}
          </Text>
        ) : null}
        <ChatUnreadBadge
          count={row.unread_count}
          testID={`venue-chat-thread-${row.pod_id}-unread`}
        />
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}
