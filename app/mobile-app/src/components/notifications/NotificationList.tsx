import { FlatList } from 'react-native';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { UserNotification } from '@/hooks/useNotifications';
import { GroupedRow } from './GroupedRow';
import { NotificationRow } from './NotificationRow';

interface Props {
  items: UserNotification[];
  emptyText: string;
  busyId: string | null;
  markAllBusy: boolean;
  onNotifClick: (item: UserNotification) => void;
  onRefresh?: () => void;
}

/** The inbox rows as one grouped card, or the empty state. */
export function NotificationList({
  items,
  emptyText,
  busyId,
  markAllBusy,
  onNotifClick,
  onRefresh,
}: Readonly<Props>) {
  return (
    <FlatList
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: spacing.screen, paddingBottom: 24 }}
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item, index }) => (
        <RiseItem index={index}>
          <GroupedRow testID={`grouped-row-${item.id}`} index={index} count={items.length}>
            <NotificationRow
              item={item}
              busy={busyId === item.id || markAllBusy}
              onPress={() => onNotifClick(item)}
              onAnswered={onRefresh}
            />
          </GroupedRow>
        </RiseItem>
      )}
      ListEmptyComponent={
        <SurfaceCard testID="notifications-empty" role="status" padding={24} alignItems="center">
          <Text fontSize={14} color="$muted">
            {emptyText}
          </Text>
        </SurfaceCard>
      }
    />
  );
}
