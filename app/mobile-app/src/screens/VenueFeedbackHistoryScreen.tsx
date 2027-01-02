import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { Stars } from '@/components/details/ProductReviews/Stars';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueFeedbackLoadError } from '@/components/venue-feedback/VenueFeedbackLoadError';
import { useVenueFeedbackHistory, type VenueFeedbackHistoryRow } from '@/hooks/useVenueFeedback';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { formatDate } from '@/utils/date-format';
import { RiseItem } from '@/animations/RiseItem';

const STAR_SIZE = 18;

/** One feedback the member gave: its stars, words, date and the venue it was about. */
function HistoryRow({
  row,
  onOpen,
}: Readonly<{ row: VenueFeedbackHistoryRow; onOpen: () => void }>) {
  const { t } = useTranslation();
  return (
    <SurfaceCard gap={8} testID={`venue-feedback-history-${row.id}`}>
      <Stars value={row.overall} size={STAR_SIZE} />
      {row.comment ? (
        <Text fontSize={14} color="$color">
          {row.comment}
        </Text>
      ) : null}
      <Text fontSize={12} color="$muted">
        {formatDate(row.created_at)}
      </Text>
      <DuncitButton
        testID={`venue-feedback-history-open-${row.id}`}
        label={t('venueFeedback.history.open')}
        variant="outline"
        size="sm"
        onPress={onOpen}
      />
    </SurfaceCard>
  );
}

/** Every venue feedback the member gave, newest first (mWeb's /venue-feedback). */
export function VenueFeedbackHistoryScreen() {
  const loadingRegion = useLoadingRegion();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const { data, loading, reload } = useVenueFeedbackHistory();

  let body;
  if (data?.length) {
    body = (
      <YStack gap={12}>
        {data.map((row, index) => (
          <RiseItem key={row.id} index={index}>
            <HistoryRow
              row={row}
              onOpen={() => navigation.navigate('VenueDetails', { venueId: row.venue_id })}
            />
          </RiseItem>
        ))}
      </YStack>
    );
  } else if (data) {
    body = (
      <EmptyState
        icon="rate-review"
        title={t('venueFeedback.history.empty')}
        testID="venue-feedback-history-empty"
      />
    );
  } else if (loading) {
    body = <Spinner {...loadingRegion} testID="venue-feedback-history-loading" color="$primary" />;
  } else {
    body = <VenueFeedbackLoadError testID="venue-feedback-history-error" onRetry={reload} />;
  }

  return (
    <StackScreen title={t('venueFeedback.history.title')} testID="venue-feedback-history-screen">
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
      >
        {body}
      </RefreshScrollView>
    </StackScreen>
  );
}
