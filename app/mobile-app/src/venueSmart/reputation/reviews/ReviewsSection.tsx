import { YStack } from 'tamagui';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenueGoogleState, VenueReplyStyle } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../../devices/LoadStates';
import { useVenueSmartFlags } from '../../shared/useVenueSmartFlags';
import { HelpLine } from '../parts';
import { useGoogleStatus, useReputationSettings, type GoogleStatus } from '../useReputation';
import { GooglePanel } from './GooglePanel';
import { ReviewList, type ReplyAi } from './ReviewList';

/** Reviews are read live from Google only once a location is mapped and Google answers (or last did). */
const canReadReviews = (status: GoogleStatus) =>
  status.location_chosen &&
  (status.state === VenueGoogleState.Connected || status.state === VenueGoogleState.SyncFailed);

/**
 * Google reviews: where the Google link stands with what to do next, then the
 * reviews with a reply flow the venue approves before anything reaches Google.
 */
export function ReviewsSection({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const status = useGoogleStatus(venueId);
  const settings = useReputationSettings(venueId);
  const flagOn = isOn(VENUE_SMART_FLAGS.REPUTATION_AI);
  const ai: ReplyAi = {
    on: flagOn && settings.data?.ai_enabled === true,
    off: flagOn && settings.data?.ai_enabled === false,
    style: settings.data?.reply_style ?? VenueReplyStyle.Professional,
  };

  return (
    <YStack gap={16}>
      <LoadStates state={status} testID="reputation-google-status">
        {status.data ? (
          <YStack gap={16}>
            <GooglePanel venueId={venueId} status={status} data={status.data} />
            {canReadReviews(status.data) ? (
              <ReviewList key={status.data.location_title} venueId={venueId} ai={ai} />
            ) : (
              <HelpLine
                testID="reputation-reviews-not-connected"
                text={t('venueReputation.reviews.notConnected')}
              />
            )}
          </YStack>
        ) : null}
      </LoadStates>
    </YStack>
  );
}
