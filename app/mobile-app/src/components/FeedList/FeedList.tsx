import type { ReactElement } from 'react';
import { FlatList } from 'react-native';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { Reveal } from '@/animations/Reveal';
import { useBarScroll } from '@/components/BottomNav';
import { ListSkeleton } from '@/components/Skeleton';
import { useScreenRefreshControl } from '@/components/PullToRefresh';
import { useBottomNavSpace } from '@/hooks/useBottomNavSpace';

interface FeedListProps<T> {
  isLoading: boolean;
  isEmpty: boolean;
  emptyText: string;
  /** Custom empty state (overrides emptyText) — e.g. an empty state with a CTA. */
  emptyComponent?: ReactElement;
  testID: string;
  data: readonly T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T, index: number) => ReactElement;
}

/** Vertical feed scaffold shared by the tab screens: a skeleton while the first
 * load is in flight, an empty message, or a virtualized list carrying the
 * screen's pull-to-refresh and room for the floating bottom nav. Backed by
 * FlatList so only the visible rows (plus a small buffer) are mounted, instead
 * of the whole list at once. */
export function FeedList<T>({
  isLoading,
  isEmpty,
  emptyText,
  emptyComponent,
  testID,
  data,
  keyExtractor,
  renderItem,
}: Readonly<FeedListProps<T>>) {
  const bottomSpace = useBottomNavSpace();
  const refreshControl = useScreenRefreshControl();
  const onScroll = useBarScroll();

  if (isLoading && isEmpty) {
    return <ListSkeleton testID={`${testID}-loading`} />;
  }

  return (
    <FlatList
      testID={testID}
      style={{ flex: 1 }}
      data={data}
      showsVerticalScrollIndicator={false}
      keyExtractor={keyExtractor}
      renderItem={({ item, index }) => <RiseItem index={index}>{renderItem(item, index)}</RiseItem>}
      refreshControl={refreshControl}
      onScroll={onScroll}
      scrollEventThrottle={32}
      contentContainerStyle={{
        padding: spacing.lg,
        paddingHorizontal: spacing.screen,
        gap: spacing.cardGap,
        paddingBottom: bottomSpace,
      }}
      ListEmptyComponent={
        emptyComponent ?? (
          <Reveal scale>
            <Text
              testID={`${testID}-empty`}
              role="status"
              textAlign="center"
              fontSize={13}
              color="$muted"
              paddingVertical={40}
            >
              {emptyText}
            </Text>
          </Reveal>
        )
      }
    />
  );
}
