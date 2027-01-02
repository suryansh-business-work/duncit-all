import { useCallback, useEffect } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { FormControlLabel, Switch } from '@mui/material';
import { FreeArrangementFields, VenueOfferAskFields } from '@duncit/forms';
import { VENUE_OFFER_ASK_LIMITS, isFreePod, isFreeVenueOfferModel } from '@duncit/utils';
import { useAskTranslation } from './ask-translation';
import OfferTermsFields from './OfferTermsFields';
import ResubmitSpotsField from './ResubmitSpotsField';
import { OfferWindowField } from './VenueSlotFields';
import { needsResubmitFreeJustification, type PodResubmitValues } from './pod-resubmit.form';
import { useResubmitVenueTerms } from './useResubmitVenueTerms';

interface Props {
  form: UseFormReturn<PodResubmitValues, unknown, PodResubmitValues>;
  /** The fast mode: pets, and points already filled in, stay folded away. */
  folded?: boolean;
  /** A window to keep when the picked venue is free for it. */
  keepWindow?: { start: string; end: string };
}

const PICKED = { shouldValidate: true } as const;

/** Where the form holds the free justification. */
const FREE_NAMES = { reason: 'free_reason', details: 'free_details', accepted: 'free_accepted' } as const;

/**
 * The new offer to the picked venue: a window it is open and free for, the
 * spots (its guests, from the venue's minimum), whether pets come, how the
 * host pays it and how much, and what they need from it with an optional note
 * — the same ask Create Pod makes, with the same shared fields. A free pod, or
 * a venue asked for free, adds Duncit's free policy, why it is free and the
 * host's acceptance. Free venue is listed only for a free pod at a venue open
 * to free bookings for initiatives; a Free carried over from a declined offer
 * is dropped once either reads as closed.
 */
export default function ResubmitOfferSection({ form, folded = false, keepWindow }: Readonly<Props>) {
  const { t } = useAskTranslation();
  const { control, watch, setValue, formState } = form;
  const venueId = watch('venue_id');
  const terms = useResubmitVenueTerms(venueId, watch('space_label'));
  const free = needsResubmitFreeJustification({ pod_type: watch('pod_type'), venue_offer_model: watch('venue_offer_model') });
  const podFree = isFreePod(watch('pod_type'));
  // The venue's switch counts only once it has been read; a paid pod never takes a free venue.
  const closedToFree = !podFree || terms.freeBooking === false;
  const pickedFree = isFreeVenueOfferModel(watch('venue_offer_model'));
  useEffect(() => {
    if (closedToFree && pickedFree) setValue('venue_offer_model', '', PICKED);
  }, [closedToFree, pickedFree, setValue]);
  const setWindow = useCallback(
    (start: string, end: string) => {
      setValue('offer_start', start, PICKED);
      setValue('offer_end', end, PICKED);
    },
    [setValue]
  );
  // Points the last request already carried need no retyping; an empty list is asked for.
  // Read from what the form started with, so typing never folds the field away.
  const askNeeded = !folded || !formState.defaultValues?.offerings?.trim();

  return (
    <>
      <OfferWindowField
        venueId={venueId}
        spaceLabel={watch('space_label')}
        start={watch('offer_start')}
        end={watch('offer_end')}
        error={formState.errors.offer_start?.message}
        onWindow={setWindow}
        preferred={keepWindow}
      />
      {venueId && (
        <>
          <ResubmitSpotsField form={form} terms={terms} />
          {!folded && (
            <Controller
              control={control}
              name="pets"
              render={({ field }) => (
                <FormControlLabel
                  control={
                    <Switch
                      checked={field.value}
                      onChange={(event) => field.onChange(event.target.checked)}
                      data-testid="pod-resubmit-pets"
                    />
                  }
                  label={t('availability.offers.pets')}
                />
              )}
            />
          )}
          <OfferTermsFields control={control} allowFree={podFree && terms.freeBooking === true} />
          {askNeeded && (
            <VenueOfferAskFields
              control={control}
              offeringsName="offerings"
              noteName="note"
              idPrefix="pod-resubmit"
              required
              labels={{
                offerings: t('availability.offers.ask.offeringsLabel'),
                offeringsHint: t('availability.offers.ask.offeringsHint'),
                note: t('availability.offers.ask.noteLabel'),
                noteHint: t('availability.offers.ask.noteHint', { vars: { max: VENUE_OFFER_ASK_LIMITS.note } }),
              }}
            />
          )}
        </>
      )}
      {free && <FreeArrangementFields control={control} names={FREE_NAMES} t={t} idPrefix="pod-resubmit" />}
    </>
  );
}
