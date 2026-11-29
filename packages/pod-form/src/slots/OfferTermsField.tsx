import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { Alert, InputAdornment, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { VenueOfferAskFields } from '@duncit/forms';
import {
  VENUE_OFFER_ASK_LIMITS,
  formatStatementMoney,
  hostOfferModelsFor,
  isFreeVenueOfferModel,
  isHostOfferModel,
  offerBelowFloor,
  venueMinBusinessLines,
  venueOfferFloor,
  venueOfferInput,
  type VenueQuote,
} from '@duncit/utils';
import { useDebouncedValue } from '@duncit/ui';

import FreeJustificationField from '../components/FreeJustificationField';
import { usePodFormData } from '../context';
import { useTranslation } from '../i18n/useTranslation';
import type { PodFormValues } from '../types';
import OfferQuoteSummary from './OfferQuoteSummary';
import { PODFORM_OFFER_HELP_KEY, PODFORM_OFFER_MODEL_KEY, VENUE_OFFER_QUOTE } from './offerQueries';
import { useVenueOfferTerms } from './useVenueOfferTerms';

/** The amount is priced once typing stops, not once per keystroke. */
const QUOTE_DEBOUNCE_MS = 300;

interface QuoteAnswer {
  venueOfferQuote: { ok: boolean; message: string | null; quote: VenueQuote | null; quote_min?: VenueQuote | null };
}

/**
 * How the host offers to pay the venue — per guest, per hour, a flat price or
 * (only at a venue open to free bookings for initiatives) a free venue (no amount; why it is free and the free policy accepted instead,
 * and the venue accepts or declines it), with a line on how the picked option
 * pays — the amount, and what they need
 * from the venue (one point per line) with an optional note. The venue's
 * minimum business shows beside it, and an amount below the one on the picked
 * basis is flagged on the field (the server refuses it: BELOW_MIN_BUSINESS). The
 * server prices the offer (the venue's charges, its GST and Duncit's commission
 * — each inside the amount or on top, by the venue-offer pricing switches of the
 * lead host when `quoteWithLeadHost`, else the venue's) at the pod's spots and
 * at the venue's minimum guests, or says why it cannot
 * be sent; the points and the note never re-price it. The venue accepts,
 * rejects or counters once the pod is sent. mWeb / native twin:
 * OfferTermsFields.
 */
export default function OfferTermsField({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { finance, config, quoteHostUserId } = usePodFormData();
  const { control, setValue, formState: { errors } } = useFormContext<PodFormValues>();
  const [start, end, model, rate, spots, hosts] = useWatch({
    control,
    name: ['pod_date_time', 'pod_end_date_time', 'venue_offer_model', 'venue_offer_rate', 'no_of_spots', 'pod_hosts_id'],
  });
  // Whose pricing switches price the quote: the picked lead host's, where this
  // editor may ask for them, else the author's own when the author is the host.
  const hostUserId = (config.quoteWithLeadHost && hosts?.[0]) || quoteHostUserId || null;
  const settledRate = useDebouncedValue(rate, QUOTE_DEBOUNCE_MS);
  const { minGuests, minBusiness, freeBooking } = useVenueOfferTerms(venueId);
  // The price only: the points and the note are left out, so typing them asks nothing.
  const offer = venueOfferInput({
    start: start ? start.toISOString() : null,
    end: end ? end.toISOString() : null,
    pax: Number(spots) || 0,
    pets: false,
    spaceLabel: '',
    model,
    rate: settledRate,
  });
  const { data } = useQuery<QuoteAnswer>(VENUE_OFFER_QUOTE, {
    // No host, no variable: the request stays exactly what it was before the switches.
    variables: { venue_id: venueId, offer, ...(hostUserId ? { host_user_id: hostUserId } : {}) },
    skip: !venueId || !offer,
    fetchPolicy: 'cache-first',
  });
  const answer = offer ? data?.venueOfferQuote : undefined;
  const currency = finance?.currency_symbol ?? '';
  const modelHelp = isHostOfferModel(model) ? t(PODFORM_OFFER_HELP_KEY[model]) : t('podForm.offer.modelHint');
  const freeVenue = isFreeVenueOfferModel(model);
  // A Free kept for a venue that turns out closed to free bookings is dropped, so a price must be picked.
  useEffect(() => {
    if (freeVenue && freeBooking === false) setValue('venue_offer_model', '', { shouldValidate: true });
  }, [freeVenue, freeBooking, setValue]);
  const money = (value: number) => formatStatementMoney(value, currency);
  const expects = venueMinBusinessLines(minBusiness, t, money);
  const floor = venueOfferFloor(minBusiness, model, t, money);
  // Only once an amount is typed: a blank field keeps its own "required" rule.
  const belowFloor = floor && String(rate ?? '').trim() !== '' && offerBelowFloor(floor, rate) ? floor : null;
  const rateHelp = belowFloor
    ? t('availability.offers.minBusiness.offerBelow', { vars: { min: belowFloor.text } })
    : t('podForm.offer.rateHint');

  return (
    <Stack spacing={2} data-testid="pod-form-offer-terms">
      <Controller
        control={control}
        name="venue_offer_model"
        render={({ field }) => (
          <TextField
            select
            fullWidth
            required
            label={t('podForm.offer.modelLabel')}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
            error={!!errors.venue_offer_model}
            helperText={errors.venue_offer_model?.message || modelHelp}
          >
            {hostOfferModelsFor(freeBooking).map((option) => (
              <MenuItem key={option} value={option}>
                {t(PODFORM_OFFER_MODEL_KEY[option])}
              </MenuItem>
            ))}
          </TextField>
        )}
      />
      {/* A free venue is offered no amount: the host says why it is free instead. */}
      {freeVenue ? (
        <FreeJustificationField place="venue" />
      ) : (
        <Controller
          control={control}
          name="venue_offer_rate"
          render={({ field }) => (
            <TextField
              fullWidth
              required
              label={t('podForm.offer.rateLabel')}
              value={field.value}
              onChange={(event) => field.onChange(event.target.value)}
              slotProps={{
                htmlInput: { inputMode: 'numeric' },
                input: { startAdornment: <InputAdornment position="start">{currency}</InputAdornment> },
              }}
              error={!!errors.venue_offer_rate || !!belowFloor}
              helperText={errors.venue_offer_rate?.message || rateHelp}
            />
          )}
        />
      )}
      {minGuests > 0 && (
        <Typography variant="caption" data-testid="pod-form-venue-minimum" sx={{ color: 'text.secondary' }}>
          {t('availability.offers.ask.venueMinimum', { vars: { min: minGuests } })}
        </Typography>
      )}
      {expects.length > 0 && (
        <Typography variant="caption" data-testid="pod-form-venue-min-business" sx={{ color: 'text.secondary' }}>
          {`${t('availability.offers.minBusiness.createPodTitle')}: ${expects.join(' · ')} — ${t('availability.offers.minBusiness.createPodHint')}`}
        </Typography>
      )}
      <VenueOfferAskFields
        control={control}
        offeringsName="venue_offer_offerings"
        noteName="venue_offer_note"
        idPrefix="pod-form"
        required
        labels={{
          offerings: t('availability.offers.ask.offeringsLabel'),
          offeringsHint: t('availability.offers.ask.offeringsHint'),
          note: t('availability.offers.ask.noteLabel'),
          noteHint: t('availability.offers.ask.noteHint', { vars: { max: VENUE_OFFER_ASK_LIMITS.note } }),
        }}
      />
      {answer?.ok && answer.quote && (
        <OfferQuoteSummary quote={answer.quote} quoteMin={answer.quote_min ?? null} currency={currency} />
      )}
      {answer && !answer.ok && answer.message && <Alert severity="warning">{answer.message}</Alert>}
    </Stack>
  );
}
