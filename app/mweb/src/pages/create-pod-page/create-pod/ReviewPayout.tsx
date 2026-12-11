import { OfferPayoutView } from '@duncit/availability-calendar';
import { useUserInfo } from '../../../user-info/useUserInfo';
import { asksMinPaidGuests } from './create-pod.min-paid-guests';
import type { CreatePodForm, CreatePodVenue } from './create-pod.types';
import { useOfferPayout } from './useOfferPayout';

interface Props {
  form: CreatePodForm;
  venues: readonly CreatePodVenue[];
}

/**
 * Details' "Your payout": the Sure payout and the Max payout the host saw on
 * Money, again just before they publish — the same server answer, read from
 * the cache. Only for the pods Money shows it to: a paid pod's priced offer to
 * a venue that is not the host's own. Native twin: ReviewPayout.
 */
export default function ReviewPayout({ form, venues }: Readonly<Props>) {
  const me = useUserInfo().me?.user_id;
  const answer = useOfferPayout(form);
  const venue = venues.find((entry) => entry.id === form.watch('venue_id'));
  const ownVenue = !!venue?.owner_user_id && venue.owner_user_id === me;
  if (ownVenue || !asksMinPaidGuests(form.getValues()) || !answer.payout) return null;
  return <OfferPayoutView payout={answer.payout} minPaidGuests={Number(form.getValues('min_paid_guests')) || null} />;
}
