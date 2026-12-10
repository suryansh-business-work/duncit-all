import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import { makeVenueOfferCounterSchema } from '@duncit/forms/schemas';
import OfferQuoteView from '../OfferQuoteView';
import OfferTermsFields from '../OfferTermsFields';
import type { OfferSide } from '../offer-target';
import OfferPayoutView from '../payout/OfferPayoutView';
import { makePodTermsSchema, podTermsDefaults, podTermsFields, podTermsInputOf, type PodTermsSource } from '../pod-terms/pod-terms';
import PodTermsFields from '../pod-terms/PodTermsFields';
import { useCounterQuote, type CounterQuoteSource } from '../useCounterQuote';
import { asksMinGuests, counterQuoteTermsOf, type CounterOfferFormValues, type CounterOfferValues } from './counter-offer.types';
import OfferImagesField from './OfferImagesField';

interface Props {
  formId: string;
  /** Who counters: the note is to the other side, and the price reads as that side reads it. */
  side: OfferSide;
  /** Prices the terms as they are typed (the venue's booking, or the host's pod). */
  quote: CounterQuoteSource;
  /** The booking's guests: a minimum may not pass them. */
  maxGuests: number;
  defaultValues: CounterOfferValues;
  /** A host countering back may change the pod's ticket and minimum paid guests beside it; null or left out asks neither. */
  podTerms?: PodTermsSource | null;
  onSubmit: (values: CounterOfferFormValues) => Promise<void>;
}

/**
 * Either side's counter: a pricing option and the amount, the fewest guests
 * paid for (a per-guest price only), what the venue provides, a note and photos
 * from the device — and, for a host's counter back, the pod's ticket and
 * minimum paid guests — with the server's price of those terms as they are
 * typed and the reader's own payout on them. The points, the note and the
 * photos never ask for a new price; pod terms that are not valid yet ask nothing.
 */
export default function CounterOfferForm({ formId, side, quote, maxGuests, defaultValues, podTerms = null, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeVenueOfferCounterSchema(t, maxGuests).extend(podTermsFields(t, podTerms)), [t, maxGuests, podTerms]);
  const podSchema = useMemo(() => makePodTermsSchema(t, podTerms), [t, podTerms]);
  const { control, handleSubmit, watch, setValue } = useForm<CounterOfferFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...defaultValues, ...podTermsDefaults(podTerms) },
  });
  const [model, rate, minGuests, ticket, minPaid] = watch(['model', 'rate', 'min_guests', 'ticket_price', 'min_paid_guests']);
  const perGuest = asksMinGuests(model);
  const typedPod = { ticket_price: ticket, min_paid_guests: minPaid };
  const podOk = podSchema.safeParse(typedPod).success;
  const podInput = podOk ? podTermsInputOf(podTerms, typedPod) : null;
  const priced = useCounterQuote(quote, podOk ? counterQuoteTermsOf({ model, rate, min_guests: minGuests }) : null, podInput);
  const goAheadAt = podInput?.min_paid_guests ?? podTerms?.min_paid_guests ?? null;

  // A hidden minimum is never sent, so it never blocks the counter either.
  useEffect(() => {
    if (!perGuest) setValue('min_guests', '');
  }, [perGuest, setValue]);

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(async (values) => onSubmit(values))}>
      <Grid container spacing={1.5}>
        <OfferTermsFields control={control} />
        {perGuest && (
          <Grid size={12}>
            <RhfTextField
              control={control}
              name="min_guests"
              type="number"
              label={t('availability.offers.minGuests')}
              hint={t('availability.offers.minGuestsHint', { vars: { max: maxGuests } })}
              slotProps={{ htmlInput: { min: 1, max: maxGuests, step: 1, inputMode: 'numeric' } }}
            />
          </Grid>
        )}
        {podTerms && <PodTermsFields control={control} spots={podTerms.pax} />}
        <Grid size={12}>
          <RhfTextField
            control={control}
            name="offerings"
            multiline
            minRows={3}
            label={t('availability.offers.offeringsLabel')}
            hint={t('availability.offers.offeringsHint')}
          />
        </Grid>
        <Grid size={12}>
          <RhfTextField
            control={control}
            name="note"
            multiline
            minRows={2}
            label={side === 'HOST' ? t('availability.offers.hostAnswer.note') : t('availability.offers.note')}
          />
        </Grid>
        <Grid size={12}>
          <OfferImagesField control={control} />
        </Grid>
      </Grid>
      <Stack spacing={1} sx={{ mt: 1 }} data-testid="counter-offer-preview">
        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
          {t('availability.offers.preview')}
        </Typography>
        {priced.loading && <LinearProgress aria-label={t('availability.offers.quoteLoading')} />}
        {priced.error && <Alert severity="error">{t('availability.offers.quoteFailed')}</Alert>}
        {priced.result && !priced.result.ok && <Alert severity="warning">{priced.result.message}</Alert>}
        <OfferPayoutView payout={priced.result?.payout} minPaidGuests={side === 'HOST' ? goAheadAt : null} />
        {priced.result?.quote && <OfferQuoteView side={side} quote={priced.result.quote} quoteMin={priced.result.quote_min} />}
      </Stack>
    </form>
  );
}
