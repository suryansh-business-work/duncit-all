import { useWindowDimensions } from 'react-native';
import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { PodCard } from '@/components/home/PodCard';
import { ListSkeleton } from '@/components/Skeleton';
import type { SavedPod } from '@/hooks/useSavedPods';
import { RefreshScrollView } from '@/components/PullToRefresh';

interface PodCardScrollProps {
  pods: SavedPod[];
  isLoading: boolean;
  emptyText: string;
  testID: string;
  onOpen: (pod: SavedPod) => void;
}

/** A simple vertical scroll of pod cards with skeleton/empty states — shared by
 * Saved Items and Pod History. */
export function PodCardScroll({
  pods,
  isLoading,
  emptyText,
  testID,
  onOpen,
}: Readonly<PodCardScrollProps>) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 32, 520);

  if (isLoading && pods.length === 0) {
    return <ListSkeleton testID={`${testID}-loading`} />;
  }

  return (
    <RefreshScrollView
      flex={1}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        padding: 16,
        paddingHorizontal: spacing.screen,
        gap: 14,
        paddingBottom: 24,
      }}
    >
      {pods.length === 0 ? (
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
      ) : (
        pods.map((pod, index) => (
          <RiseItem key={pod.id} index={index}>
            <PodCard pod={pod} width={cardWidth} onPress={() => onOpen(pod)} />
          </RiseItem>
        ))
      )}
    </RefreshScrollView>
  );
}
