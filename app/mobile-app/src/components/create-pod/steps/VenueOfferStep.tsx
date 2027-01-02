import { useEffect } from 'react';
import { Text, YStack } from 'tamagui';
import { isFreePod, isFreeVenueOfferModel, minPaidGuestsBounds } from '@duncit/utils';

import { MinPaidGuestsField } from '@/components/venue-offer/MinPaidGuestsField';
import { OfferPayoutAnswer } from '@/components/venue-offer/OfferPayoutAnswer';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { useMeStore } from '@/stores/me.store';
import { asksMinPaidGuests } from '../create-pod.form';
import type { CreatePodForm, CreatePodVenue } from '../create-pod.types';
import { FREE_JUSTIFICATION_NAMES, FreeArrangementFields } from '../free-arrangement';
import { OnScreen } from '../ScreenGate';
import { OfferAskFields } from './VenueSlotStep/OfferAskFields';
import { OfferTermsFields } from './VenueSlotStep/OfferTermsFields';
import { VenueMinBusinessNote } from './VenueSlotStep/VenueMinBusinessNote';
import { VenueQuoteCard, type VenueQuoteState } from './VenueSlotStep/VenueQuoteCard';

interface Props {
  form: CreatePodForm;
  venues: readonly CreatePodVenue[];
  /** The server's quote for the offer (the stepper owns it). */
  quote: VenueQuoteState;
  currencySymbol: string;
}

/**
 * Money's offer for the venue (its terms on the Offer screen, the minimum paid
 * guests on Ticket), shown only to a pod that sends its venue one.
 * The venue's minimum business comes first: an offer below the amount on the
 * basis the host pays on does not leave Money (the schema) and is refused
 * by the server. Then how the host pays and how much, why a free venue is free,
 * what they need from the venue, and the server's quote at both ends of the
 * guests. The venue accepts, rejects or counters it once the pod is sent.
 * Free is offered only at a venue open to free bookings for initiatives; a Free
 * picked for another venue (or kept in a draft) is dropped once the venue reads
 * as closed to it. A paid pod's priced offer to a venue that is not the host's
 * own also names the fewest paid guests it goes ahead with (required; it starts
 * at the venue's own minimum), with the host's own payout at that minimum and
 * with every seat sold, worked out by the server as the ticket price and the
 * minimum are typed. mWeb twin: VenueOfferStep.
 */
export function VenueOfferStep({ form, venues, quote, currencySymbol }: Readonly<Props>) {
  const { t } = useTranslation();
  const venueId = form.watch('venue_id');
  const venue = venues.find((entry) => entry.id === venueId) ?? null;
  const allowFree = venue?.offer_free_booking === true;
  // A free venue asks no amount: the host says why it is free instead.
  const model = form.watch('venue_offer_model');
  const freeVenue = isFreeVenueOfferModel(model);
  // The host's own venue has no other side to agree a minimum with.
  const me = useMeStore((s) => s.data?.me?.user_id) ?? null;
  const ownVenue = !!venue?.owner_user_id && venue.owner_user_id === me;
  const asksMin =
    !ownVenue && asksMinPaidGuests({ pod_type: form.watch('pod_type'), venue_offer_model: model });
  // A minimum typed (or drafted) before the host picked their own venue is dropped, as on mWeb:
  // the field is hidden there, so it must never hold the step back or be sent.
  const typedMin = form.watch('min_paid_guests_text');
  useEffect(() => {
    if (ownVenue && typedMin) {
      form.setValue('min_paid_guests_text', '', { shouldDirty: true, shouldValidate: true });
    }
  }, [ownVenue, typedMin, form]);
  // An empty minimum takes the venue's own once the server's payout names it,
  // so the least payout shown is the one the booking cutoff enforces.
  const suggested = asksMin ? (quote.payout?.result?.payout?.min.paid_guests ?? null) : null;
  useEffect(() => {
    if (suggested && !form.getValues('min_paid_guests_text').trim()) {
      form.setValue('min_paid_guests_text', String(suggested), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }, [suggested, form]);
  const spots = Number(form.watch('no_of_spots_text')) || 0;
  // Only once the venue is known: a venue list still loading must not drop a draft's Free.
  const closedToFree = venue !== null && !allowFree;
  useEffect(() => {
    if (closedToFree && freeVenue) {
      form.setValue('venue_offer_model', '', { shouldDirty: true, shouldValidate: true });
    }
  }, [closedToFree, freeVenue, form]);

  return (
    <>
      <OnScreen name="offer">
        <SurfaceCard>
          <YStack gap={16} testID="create-pod-offer-step">
            <VenueMinBusinessNote
              rows={venue?.offer_min_business}
              minSpend={venue?.offer_min_spend}
            />
            <Text fontSize={14} fontWeight="700" color="$color">
              {t('mweb.createPod.offer.title')}
            </Text>
            <OfferTermsFields form={form} allowFree={allowFree} />
            {freeVenue ? (
              <FreeArrangementFields
                control={form.control}
                names={FREE_JUSTIFICATION_NAMES}
                testIDPrefix="create-pod-venue"
              />
            ) : null}
            <OfferAskFields
              control={form.control}
              offeringsName="venue_offer_offerings"
              noteName="venue_offer_note"
            />
            <VenueQuoteCard
              {...quote}
              currencySymbol={currencySymbol}
              free={freeVenue}
              podFree={isFreePod(form.watch('pod_type'))}
            />
          </YStack>
        </SurfaceCard>
      </OnScreen>
      {/* The fewest paid guests is about the ticket, so it sits under the price. */}
      {asksMin ? (
        <OnScreen name="ticket">
          <SurfaceCard gap={10}>
            {/* A pod of one spot has no paid seat to ask a minimum of. */}
            {minPaidGuestsBounds(spots).max > 0 ? (
              <MinPaidGuestsField
                control={form.control}
                name="min_paid_guests_text"
                spots={spots}
                value={form.watch('min_paid_guests_text')}
              />
            ) : null}
            <OfferPayoutAnswer state={quote.payout} testID="create-pod-payout" />
          </SurfaceCard>
        </OnScreen>
      ) : null}
    </>
  );
}
