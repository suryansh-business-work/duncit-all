import { Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseItem } from '@/animations/RiseItem';
import { EmptyState } from '@/components/EmptyState';
import { SavedPodRow } from '@/components/library/SavedPodRow';
import { ListSkeleton } from '@/components/Skeleton';
import type { SavedPod } from '@/hooks/useSavedPods';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

interface PodCardScrollProps {
  pods: SavedPod[];
  isLoading: boolean;
  emptyText: string;
  testID: string;
  onOpen: (pod: SavedPod) => void;
  onUnsave: (pod: SavedPod) => void;
  /** The pod whose bookmark is being removed. */
  busyId?: string | null;
  unsaveFailed?: boolean;
}

/** Saved Items' compact rows, with skeleton and empty states. */
export function PodCardScroll({
  pods,
  isLoading,
  emptyText,
  testID,
  onOpen,
  onUnsave,
  busyId,
  unsaveFailed = false,
}: Readonly<PodCardScrollProps>) {
  const { t } = useTranslation();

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
        gap: 12,
        paddingBottom: 24,
      }}
    >
      {unsaveFailed ? (
        <Text role="alert" testID="saved-unsave-error" color="$danger">
          {t('mweb.saved.unsaveFailed')}
        </Text>
      ) : null}
      {pods.length === 0 ? (
        <EmptyState icon="bookmark-border" title={emptyText} testID={`${testID}-empty`} />
      ) : (
        pods.map((pod, index) => (
          <RiseItem key={pod.id} index={index}>
            <SavedPodRow pod={pod} onOpen={onOpen} onUnsave={onUnsave} busy={busyId === pod.id} />
          </RiseItem>
        ))
      )}
    </RefreshScrollView>
  );
}
