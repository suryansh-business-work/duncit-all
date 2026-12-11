import { OfferPayoutView } from '@/components/venue-offer/OfferPayoutView';
import type { VenueQuoteState } from './steps/VenueSlotStep/VenueQuoteCard';

interface Props {
  /** The stepper's live payout answer, the one Money showed. */
  payout: VenueQuoteState['payout'];
}

/**
 * Details' "Your payout": the Sure payout and the Max payout the host saw on
 * Money, again just before they publish — the same answer, not asked again.
 * The stepper only asks it for the pods Money shows it to (a paid pod's priced
 * offer to a venue that is not the host's own), so nothing shows for any
 * other pod, nor while the server has not accepted the terms. mWeb twin:
 * ReviewPayout.
 */
export function ReviewPayout({ payout }: Readonly<Props>) {
  const answer = payout?.result;
  if (!answer?.ok || !answer.payout) return null;
  return <OfferPayoutView payout={answer.payout} testID="create-pod-review-payout" />;
}
