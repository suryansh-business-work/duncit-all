import { Linking } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScrollView, Spinner, Text, YStack } from 'tamagui';

import { radii, spacing } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { EmptyState } from '@/components/EmptyState';
import { useLoadingRegion } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueReviewTarget } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueReviewLanding, type VenueReviewLanding } from '@/hooks/useVenueFeedback';
import { rememberPendingVenueFeedback } from '@/navigation/pendingVenueFeedback';
import type { RootStackParamList } from '@/navigation/types';
import { recordVenueReviewClick } from '@/services/venue-feedback';
import { useAuthStore } from '@/stores/auth.store';
import { fireAndForget } from '@/utils/fire-and-forget';

const COVER_HEIGHT = 180;

interface ChoicesProps {
  landing: VenueReviewLanding;
  onGoogle: (url: string) => void;
  onFeedback: () => void;
  signedIn: boolean;
}

/** The two buttons every guest gets — Google's own review page and Duncit feedback. */
function ReviewChoices({ landing, onGoogle, onFeedback, signedIn }: Readonly<ChoicesProps>) {
  const { t } = useTranslation();
  const googleUrl = landing.google_review_url ?? '';
  return (
    <YStack gap={16}>
      {landing.cover_image_url ? (
        <AppImage
          testID="venue-review-cover"
          source={{ uri: landing.cover_image_url }}
          style={{ width: '100%', height: COVER_HEIGHT, borderRadius: radii.xs }}
          resizeMode="cover"
          accessibilityLabel={landing.venue_name}
        />
      ) : null}
      <SurfaceCard gap={12}>
        <Text role="heading" fontSize={20} fontWeight="700" color="$color">
          {t('venueFeedback.landing.title', { vars: { venue: landing.venue_name } })}
        </Text>
        <Text fontSize={14} color="$muted">
          {t('venueFeedback.landing.intro')}
        </Text>
        <DuncitButton
          testID="venue-review-google"
          label={t('venueFeedback.landing.google')}
          accessibilityHint={t('venueFeedback.landing.googleHint')}
          variant="outline"
          fullWidth
          disabled={!googleUrl}
          onPress={() => onGoogle(googleUrl)}
        />
        {googleUrl ? null : (
          <Text testID="venue-review-no-google" fontSize={13} color="$muted">
            {t('venueFeedback.landing.noGoogle')}
          </Text>
        )}
        <DuncitButton
          testID="venue-review-feedback"
          label={t('venueFeedback.landing.duncit')}
          accessibilityHint={t(
            signedIn ? 'venueFeedback.landing.duncitHint' : 'venueFeedback.landing.signIn',
          )}
          fullWidth
          onPress={onFeedback}
        />
        <Text fontSize={12} color="$muted">
          {t('venueFeedback.landing.notEndorsed')}
        </Text>
      </SurfaceCard>
    </YStack>
  );
}

/**
 * Where a venue's review QR lands (mWeb's /review/:venueId). Works signed out:
 * everybody gets both buttons, and nobody is ever shown a Google rating. Each
 * press is counted, and a failed count never stands in the way. Duncit
 * feedback needs an account, so a signed-out guest signs in first and the form
 * opens straight after (pendingVenueFeedback).
 */
export function VenueReviewLandingScreen() {
  const loadingRegion = useLoadingRegion();
  const route = useRoute<RouteProp<RootStackParamList, 'VenueReviewLanding'>>();
  const { venueId, src, ref } = route.params;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const signedIn = useAuthStore((s) => !!s.token);
  const { landing, loading } = useVenueReviewLanding(venueId, src, ref);

  const openGoogle = (url: string) => {
    // The button is off without a Google page; a press that still arrives opens nothing and counts nothing.
    if (!url) return;
    fireAndForget(recordVenueReviewClick(venueId, VenueReviewTarget.Google, src));
    fireAndForget(Linking.openURL(url));
  };
  const openFeedback = () => {
    fireAndForget(recordVenueReviewClick(venueId, VenueReviewTarget.Feedback, src));
    if (signedIn) {
      navigation.navigate('VenueFeedback', { venueId });
      return;
    }
    rememberPendingVenueFeedback(venueId);
    navigation.navigate('Login');
  };

  let body;
  if (loading) {
    body = <Spinner {...loadingRegion} testID="venue-review-loading" color="$primary" />;
  } else if (landing) {
    body = (
      <ReviewChoices
        landing={landing}
        onGoogle={openGoogle}
        onFeedback={openFeedback}
        signedIn={signedIn}
      />
    );
  } else {
    body = (
      <EmptyState
        icon="link-off"
        title={t('venueFeedback.landing.notFound')}
        testID="venue-review-not-found"
      />
    );
  }

  return (
    <StackScreen title={landing?.venue_name ?? ''} testID="venue-review-screen">
      {/* No pull-to-refresh: every read of this page counts as a scan. */}
      <ScrollView
        flex={1}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
      >
        {body}
      </ScrollView>
    </StackScreen>
  );
}
