import { useRoute, type RouteProp } from '@react-navigation/native';
import { Spinner, Text } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { VENUE_FEEDBACK_WINDOW_DAYS } from '@duncit/utils';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueFeedbackForm } from '@/components/venue-feedback/VenueFeedbackForm';
import { VenueFeedbackLoadError } from '@/components/venue-feedback/VenueFeedbackLoadError';
import { useMyVenueFeedback } from '@/hooks/useVenueFeedback';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

/**
 * The signed-in guest's Duncit feedback on a venue (mWeb's
 * /venue/:venueId/feedback): open for a pod they checked in to there within
 * the feedback window. Feedback already given opens as itself, and sending
 * again edits it.
 */
export function VenueFeedbackScreen() {
  const loadingRegion = useLoadingRegion();
  const route = useRoute<RouteProp<RootStackParamList, 'VenueFeedback'>>();
  const { venueId } = route.params;
  const { t } = useTranslation();
  const { data, loading, reload } = useMyVenueFeedback(venueId);
  const firstVisit = data?.eligible[0];

  // The form owns its scroll and pinned Send; the other states scroll here.
  let form;
  let body;
  if (data && firstVisit) {
    form = (
      <VenueFeedbackForm data={data} firstVisitId={firstVisit.experience_id} onSaved={reload} />
    );
  } else if (data) {
    // Nothing to rate: say when feedback opens rather than show stars the server would refuse.
    body = (
      <SurfaceCard gap={8} testID="venue-feedback-not-eligible">
        <Text fontSize={15} fontWeight="600" color="$color">
          {t('venueFeedback.form.notEligible')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('venueFeedback.form.window', {
            vars: { days: String(VENUE_FEEDBACK_WINDOW_DAYS) },
          })}
        </Text>
      </SurfaceCard>
    );
  } else if (loading) {
    body = <Spinner {...loadingRegion} testID="venue-feedback-loading" color="$primary" />;
  } else {
    body = <VenueFeedbackLoadError testID="venue-feedback-load-error" onRetry={reload} />;
  }

  return (
    <StackScreen title={t('venueFeedback.form.title')} testID="venue-feedback-screen">
      {form ?? (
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
      )}
    </StackScreen>
  );
}
