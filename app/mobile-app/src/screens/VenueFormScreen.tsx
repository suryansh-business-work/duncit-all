import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing, radii } from '@duncit/auth-tokens';
import type { RegisterVenueMode } from '@duncit/forms/schemas';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { PublishPageCard } from '@/components/public-page';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { VenueRegistrationForm } from '@/components/venue-registration/VenueRegistrationForm';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueRegistration, type RegistrationVenue } from '@/hooks/useVenueRegistration';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The path's word for "no venue yet" (/register-venue/new), as on the web. */
const NEW_VENUE = 'new';

/** Under review a venue is read-only; an approved one allows its own few edits. */
function modeOf(status: string | undefined): RegisterVenueMode {
  if (status === 'SUBMITTED') return 'view';
  return status === 'APPROVED' ? 'edit-approved' : 'register';
}

/** The mark beside the status sentence, as the web's alert draws one. */
const STATUS_ICONS: Record<string, 'info' | 'check-circle' | 'error-outline'> = {
  SUBMITTED: 'info',
  APPROVED: 'check-circle',
  REJECTED: 'error-outline',
};

/** Where the application stands, in a sentence; nothing while it is a draft. */
function StatusNote({ venue }: Readonly<{ venue: RegistrationVenue }>) {
  const { t } = useTranslation();
  const { primary, danger } = useThemeColors();
  const notes = venue.reviewer_notes || t('partners.registerVenuePage.seeNotes');
  const text: Record<string, string> = {
    SUBMITTED: t('partners.page.applicationUnderReviewViewOnly'),
    APPROVED: t('partners.registerVenuePage.approvedEditHint'),
    REJECTED: t('partners.registerVenuePage.rejectedHint', { vars: { notes } }),
  };
  if (!text[venue.status]) return null;
  const rejected = venue.status === 'REJECTED';
  return (
    <XStack padding={spacing.card} gap={10} borderRadius={radii.md} backgroundColor="$soft">
      <MaterialIcons
        name={STATUS_ICONS[venue.status]}
        size={20}
        color={rejected ? danger : primary}
      />
      <Text
        role="status"
        testID="venue-form-status"
        flex={1}
        fontSize={13}
        color={rejected ? '$danger' : '$color'}
      >
        {text[venue.status]}
      </Text>
    </XStack>
  );
}

/**
 * Add a venue (/register-venue/new) or edit one (/register-venue/:venueId): the
 * Partner app's venue form, in the app. mWeb twin: pages/register-venue-page.
 */
export function VenueFormScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueForm'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const venueId = params.venueId === NEW_VENUE ? null : params.venueId;
  const { record, error, refetch } = useVenueRegistration(venueId);
  const venue = record?.venue ?? null;
  const title =
    venue?.venue_name ||
    t(venue ? 'partners.registerVenuePage.yourVenue' : 'partners.common.registerYourVenue');

  return (
    <StackScreen title={title} testID="venue-form-screen">
      <ScreenFooterProvider>
        <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <YStack
            gap={spacing.lg}
            paddingTop={spacing.sm}
            paddingHorizontal={spacing.screen}
            paddingBottom={48}
          >
            <Text fontSize={13} color="$muted">
              {t('partners.registerVenuePage.completeEachSection')}
            </Text>
            {error ? (
              <LoadErrorNotice
                testID="venue-form-load-error"
                message={error}
                onRetry={() => fireAndForget(refetch())}
              />
            ) : null}
            {!record && !error ? (
              <Spinner
                role="progressbar"
                aria-label={t('mweb.a11y.loading')}
                testID="venue-form-loading"
                color="$primary"
              />
            ) : null}
            {record?.notFound ? (
              <Text role="alert" testID="venue-form-not-found" fontSize={14} color="$danger">
                {t('partners.page.thisVenueRegistrationWasNotFound')}
              </Text>
            ) : null}
            {venue ? <StatusNote venue={venue} /> : null}
            {venue?.status === 'APPROVED' ? (
              <PublishPageCard kind="VENUE" refId={venue.id} title={venue.venue_name ?? ''} />
            ) : null}
            {record && !record.notFound ? (
              // A venue that moves on (submitted, then approved) opens in its new mode.
              <VenueRegistrationForm
                key={`${venue?.id ?? NEW_VENUE}-${venue?.status ?? ''}`}
                record={record}
                mode={modeOf(venue?.status)}
                onSubmitted={(id) => navigation.replace('VenueForm', { venueId: id })}
              />
            ) : null}
          </YStack>
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}
