import { useEffect } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { FreeArrangementFields, VenueOfferAskFields } from '@duncit/forms';
import { VenueMinBusinessNote } from '@duncit/availability-calendar';
import { VENUE_OFFER_ASK_LIMITS, formatStatementMoney, isFreeVenueOfferModel } from '@duncit/utils';
import { requiredLabel } from '../../../../forms/components/requiredLabel';
import { usePricing } from '../../../../hooks/usePricing';
import { useTranslation } from '../../../../i18n/useTranslation';
import { useUserInfo } from '../../../../user-info/useUserInfo';
import { asksMinPaidGuests } from '../create-pod.min-paid-guests';
import { isFreePodType } from '../create-pod.types';
import { FREE_JUSTIFICATION_NAMES, type CreatePodForm, type CreatePodVenue } from '../create-pod.types';
import { useOfferQuote } from '../useOfferQuote';
import OfferMinPaidGuests from './OfferMinPaidGuests';
import OfferTermsFields from './OfferTermsFields';
import VenueQuoteCard from './VenueQuoteCard';
import OnScreen from '../ScreenGate';
import { SURFACE_SX } from '../../../../theme';

interface Props {
  form: CreatePodForm;
  venues: readonly CreatePodVenue[];
}

/**
 * Money's offer for the venue, shown only to a pod that sends its venue one.
 * The venue's minimums come first: an offer below the amount on the
 * basis the host pays on, or short of the minimum spend, does not leave Money
 * (the schema) and is refused
 * by the server. Then how the host pays and how much, why a free venue is free,
 * what they need from the venue, and the server's quote at both ends of the
 * guests. The venue accepts, rejects or counters it once the pod is sent.
 * Free is offered only at a venue open to free bookings for initiatives; a Free
 * picked for another venue (or kept in a draft) is dropped once the venue reads
 * as closed to it. A paid pod's priced offer to a venue that is not the host's
 * own also names the fewest paid guests it goes ahead with (optional), with the
 * host's private payout (OfferMinPaidGuests); a minimum typed before the host
 * picked their own venue is dropped. Native twin: VenueOfferStep.
 */
export default function VenueOfferStep({ form, venues }: Readonly<Props>) {
  const { t } = useTranslation();
  const { currency } = usePricing();
  const quote = useOfferQuote(form);
  const venueId = form.watch('venue_id');
  const venue = venues.find((entry) => entry.id === venueId) ?? null;
  const allowFree = venue?.offer_free_booking === true;
  const freeVenue = isFreeVenueOfferModel(form.watch('venue_offer_model'));
  // Only once the venue is known: a venue list still loading must not drop a draft's Free.
  const closedToFree = venue !== null && !allowFree;
  useEffect(() => {
    if (closedToFree && freeVenue) form.setValue('venue_offer_model', '', { shouldDirty: true, shouldValidate: true });
  }, [closedToFree, freeVenue, form]);
  // The host's own venue has no other side to agree a minimum with.
  const me = useUserInfo().me?.user_id;
  const ownVenue = !!venue?.owner_user_id && venue.owner_user_id === me;
  form.watch('pod_type');
  const asksMin = !ownVenue && asksMinPaidGuests(form.getValues());
  const typedMin = form.watch('min_paid_guests');
  useEffect(() => {
    if (ownVenue && typedMin) form.setValue('min_paid_guests', '', { shouldDirty: true, shouldValidate: true });
  }, [ownVenue, typedMin, form]);

  return (
    <>
      <OnScreen name="offer">
        <Stack spacing={2} sx={{ ...SURFACE_SX, p: 2 }} data-testid="create-pod-offer-step">
          <VenueMinBusinessNote
            rows={venue?.offer_min_business}
            minSpend={venue?.offer_min_spend}
            money={(value) => formatStatementMoney(value, currency)}
            testId="create-pod-venue-min-business"
          />
          <Typography variant="subtitle2" component="h3">{t('mweb.createPod.offer.title')}</Typography>
          <OfferTermsFields form={form} allowFree={allowFree} />
          {freeVenue && (
            <FreeArrangementFields control={form.control} names={FREE_JUSTIFICATION_NAMES} t={t} idPrefix="create-pod-venue" />
          )}
          <VenueOfferAskFields
            control={form.control}
            offeringsName="venue_offer_offerings"
            noteName="venue_offer_note"
            idPrefix="create-pod"
            labels={{
              offerings: requiredLabel(t('availability.offers.ask.offeringsLabel'), true),
              offeringsHint: t('availability.offers.ask.offeringsHint'),
              note: t('availability.offers.ask.noteLabel'),
              noteHint: t('availability.offers.ask.noteHint', { vars: { max: VENUE_OFFER_ASK_LIMITS.note } }),
            }}
          />
          <VenueQuoteCard
            quote={quote.quote}
            quoteMin={quote.quoteMin}
            message={quote.message}
            loading={quote.loading}
            error={quote.error}
            free={freeVenue}
            podFree={isFreePodType(form.watch('pod_type'))}
          />
        </Stack>
      </OnScreen>
      {/* The minimum is priced from the ticket, so it is asked under it. */}
      {asksMin && (
        <OnScreen name="ticket">
          <Box sx={{ ...SURFACE_SX, p: 2 }}>
            <OfferMinPaidGuests form={form} />
          </Box>
        </OnScreen>
      )}
    </>
  );
}
