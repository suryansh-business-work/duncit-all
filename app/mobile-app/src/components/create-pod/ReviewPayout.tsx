import { Text, YStack } from 'tamagui';

import { OfferPayoutView } from '@/components/venue-offer/OfferPayoutView';
import { useTranslation } from '@/hooks/useTranslation';
import type { VenueQuoteState } from './steps/VenueSlotStep/VenueQuoteCard';

interface Props {
  /** The stepper's live payout answer, the one Money showed. */
  payout: VenueQuoteState['payout'];
  /** The host's minimum paid guests, when one is named: the pod goes ahead at it. */
  minPaidGuests?: number | null;
}

/**
 * Details' "Your payout": the Sure payout and the Max payout the host saw on
 * Money, again just before they publish — the same answer, not asked again —
 * with the go-ahead rule and the capacity under the cards.
 * The stepper only asks it for the pods Money shows it to (a paid pod's priced
 * offer to a venue that is not the host's own), so nothing shows for any
 * other pod, nor while the server has not accepted the terms. mWeb twin:
 * ReviewPayout.
 */
export function ReviewPayout({ payout, minPaidGuests = null }: Readonly<Props>) {
  const { t } = useTranslation();
  const answer = payout?.result;
  if (!answer?.ok || !answer.payout) return null;
  return (
    <YStack gap={8}>
      <OfferPayoutView payout={answer.payout} testID="create-pod-review-payout" />
      {minPaidGuests ? (
        <Text
          testID="create-pod-review-payout-confirms"
          fontSize={12}
          fontWeight="700"
          color="$muted"
        >
          {t('availability.agreement.confirmsAt', { vars: { count: minPaidGuests } })}
        </Text>
      ) : null}
      <Text testID="create-pod-review-payout-capacity" fontSize={12} color="$muted">
        {t('availability.agreement.capacity', { vars: { paid: answer.payout.max.paid_guests } })}
      </Text>
    </YStack>
  );
}
