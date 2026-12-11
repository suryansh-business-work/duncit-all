import { offerEarningsArgs, offerGuestFloor } from '@duncit/utils';

import { minPaidGuestsOk } from '@/components/venue-offer/pod-terms';
import { useOfferPayout } from '@/hooks/useOfferPayout';
import { useOfferQuote } from '@/hooks/useOfferQuote';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueSlots } from '@/hooks/useVenueSlots';
import { useMeStore } from '@/stores/me.store';
import { asksMinPaidGuests, venueOfferPriceOf } from '../create-pod.form';
import type { CreatePodForm, CreatePodFormValues, CreatePodVenue } from '../create-pod.types';
import { venueSpaces } from '../steps/VenueSlotStep/venueSpaces';

/**
 * What the venue costs the pod, for the Pricing panel: a held slot's price (a
 * Pod Request, or a club admin's edit), else the server's quote total for the
 * host's offer (what the pod pays: the GST and Duncit's fee inside the price or
 * on top, as the host's pricing switches say) — never a raw slot
 * price. An offer is for at least the venue's minimum guests
 * (`offerMinGuests`; a held slot was agreed already, so its own capacity is all
 * that bounds it), and its money feeds the earnings preview at both ends of the
 * guests. The quote is asked without the points or the note, so typing those
 * never re-prices. Beside it, the host's own payout with the ticket price and
 * the minimum paid guests typed (`venueQuote.payout`) — asked on its own, for a
 * paid pod's priced offer to a venue that is not theirs, so the ticket price
 * never re-prices the venue. mWeb twin: useStepperSelections' useVenueCost.
 */
/** What the payout is asked with, or null when the pod has none to show. */
function payoutVarsOf(
  values: CreatePodFormValues,
  offer: ReturnType<typeof venueOfferPriceOf>,
  hostUserId: string | null,
  ownVenue: boolean,
) {
  const ticket = Number(values.pod_amount_text) || 0;
  const min = values.min_paid_guests_text.trim();
  const spots = Number(values.no_of_spots_text) || 0;
  const asks =
    !!offer && !values.partner_request_id && !ownVenue && asksMinPaidGuests(values) && ticket > 0;
  if (!offer || !asks || !minPaidGuestsOk(min, spots)) return null;
  return {
    venue_id: values.venue_id,
    offer,
    host_user_id: hostUserId,
    pod_terms: { ticket_price: ticket, ...(min ? { min_paid_guests: Number(min) } : {}) },
  };
}

export function useVenueCost(form: CreatePodForm, venues: readonly CreatePodVenue[]) {
  const { t } = useTranslation();
  const values = form.watch();
  const physical = values.pod_mode === 'PHYSICAL';
  const venueId = values.venue_id;
  const slotId = values.venue_slot_id;
  const { slots } = useVenueSlots(physical && slotId ? venueId : '', values.partner_request_id);
  const offer = physical && !slotId ? venueOfferPriceOf(values) : null;
  // The signed-in user sends the offer, so their own pricing switches price it.
  const hostUserId = useMeStore((s) => s.data?.me?.user_id) ?? null;
  const venueQuote = useOfferQuote(physical ? venueId : '', offer, hostUserId);
  const selectedVenue = venues.find((venue) => venue.id === venueId) ?? null;
  const space = venueSpaces(selectedVenue).find((item) => item.label === values.venue_space_label);
  const ownVenue = !!selectedVenue?.owner_user_id && selectedVenue.owner_user_id === hostUserId;
  const payout = useOfferPayout(
    payoutVarsOf(values, offer, hostUserId, ownVenue),
    t('availability.offers.quoteFailed'),
  );

  if (slotId) {
    const selectedSlot = slots.find((slot) => slot.id === slotId) ?? null;
    return {
      selectedVenue,
      // A booked slot sends no offer, so no payout is asked for it.
      venueQuote: { ...venueQuote, payout: null },
      amount: selectedSlot?.price ?? null,
      bookedCapacity: selectedSlot?.capacity,
      offerMinGuests: 0,
      offerEarnings: null,
    };
  }
  const { quote, quoteMin } = venueQuote;
  const offering = physical && !values.partner_request_id;
  return {
    selectedVenue,
    venueQuote: { ...venueQuote, payout },
    amount: quote?.total ?? null,
    bookedCapacity: space?.capacity,
    offerMinGuests: offering
      ? offerGuestFloor(selectedVenue?.offer_min_guests, space?.capacity)
      : 0,
    // The quote priced at the venue's minimum names its guests (`pax`); the
    // offer names the model and window the venue's minimum business is keyed on.
    offerEarnings: quote
      ? offerEarningsArgs(
          quote,
          quoteMin,
          quoteMin?.pax ?? 0,
          Number(values.no_of_spots_text) || 0,
          offer,
        )
      : null,
  };
}
