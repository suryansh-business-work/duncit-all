import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  makeBookingOffersSchema,
  toBookingOffersValues,
  type BookingOffersValues,
  type VenueOfferSettings,
} from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { InfoTip } from '@/components/InfoTip';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { AutoAcceptToggle } from './AutoAcceptToggle';
import { MinBusinessRows } from './MinBusinessRows';

export interface BookingOffersFormProps {
  /** The venue's own settings as stored (`VenueSettings.offers`); 0 = Duncit's default. */
  stored: VenueOfferSettings | null;
  /** What is in effect for the venue (`Venue.offer_*`): its own value, or Duncit's default where it set 0. */
  effective: VenueOfferSettings;
  saving: boolean;
  saved: boolean;
  error: string | null;
  onSubmit: (values: BookingOffersValues) => void;
}

/**
 * The venue's Booking offers: the fewest guests a host's offer may be for, the
 * hours either side has to answer an offer or a counter before it expires, and
 * the least it takes on each basis (at least one amount) and the minimum spend
 * one booking's offer must reach — Create Pod refuses an offer below either —
 * and whether the venue is open to free bookings for initiatives (only then may
 * a host offer it Free: ₹0, no commission or earnings, and a free pod), and
 * the highlighted Auto-accept switch (an offer that meets the minimums is booked
 * at once; a warning comes first).
 * It is drawn as two cards — what a booking must meet, then the two switches —
 * with Save under them.
 * 0 leaves a number to Duncit's default; each hint says what is in effect now. The
 * Tamagui twin of mWeb's and the Partners console's Booking offers card — the
 * same rules and the same `venueSettings.offers.*` copy (rule 27).
 */
export function BookingOffersForm({
  stored,
  effective,
  saving,
  saved,
  error,
  onSubmit,
}: Readonly<BookingOffersFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBookingOffersSchema(t), [t]);
  const { control, handleSubmit } = useForm<BookingOffersValues, unknown, BookingOffersValues>({
    resolver: formResolver<BookingOffersValues>(schema),
    defaultValues: toBookingOffersValues(stored),
  });
  const submit = handleSubmit((values) => onSubmit(values));

  return (
    <YStack gap={spacing.cardGap} testID="venue-offer-settings-form">
      <SurfaceCard gap={16} testID="venue-offer-settings-minimums">
        <SectionHeader title={t('venueSettings.offers.title')} />
        <Text fontSize={13} color="$muted">
          {t('venueSettings.offers.intro')}
        </Text>
        <FormTextField
          control={control}
          name="min_guests"
          label={t('venueSettings.offers.minGuests')}
          hint={t('venueSettings.offers.minGuestsHint', {
            vars: { count: effective.min_guests },
          })}
          keyboardType="number-pad"
          digitsOnly
        />
        <FormTextField
          control={control}
          name="response_hours"
          label={t('venueSettings.offers.responseHours')}
          hint={t('venueSettings.offers.responseHoursHint', {
            vars: { count: effective.response_hours },
          })}
          keyboardType="number-pad"
          digitsOnly
        />
        <MinBusinessRows control={control} />
        <FormTextField
          control={control}
          name="min_spend"
          label={t('venueSettings.offers.minSpend')}
          hint={t('venueSettings.offers.minSpendHint')}
          labelAction={
            <InfoTip
              testID="venue-offer-settings-min-spend-info"
              title={t('venueSettings.offers.minSpend')}
              text={t('venueSettings.offers.minSpendInfo')}
            />
          }
          keyboardType="decimal-pad"
        />
      </SurfaceCard>
      <SurfaceCard gap={16} testID="venue-offer-settings-switches">
        <Controller
          control={control}
          name="free_booking"
          render={({ field }) => (
            <ToggleRow
              testID="venue-offer-settings-free-booking"
              label={t('venueSettings.offers.freeBooking')}
              hint={t('venueSettings.offers.freeBookingHint')}
              labelAction={
                <InfoTip
                  testID="venue-offer-settings-free-booking-info"
                  title={t('venueSettings.offers.freeBooking')}
                  text={t('venueSettings.offers.freeBookingInfo')}
                />
              }
              value={field.value}
              onChange={field.onChange}
              disabled={saving}
            />
          )}
        />
        <AutoAcceptToggle control={control} disabled={saving} />
      </SurfaceCard>
      {error ? (
        <Text testID="venue-offer-settings-error" role="alert" fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}
      {saved ? (
        <Text testID="venue-offer-settings-saved" role="status" fontSize={13} color="$success">
          {t('venueSettings.offers.saved')}
        </Text>
      ) : null}
      <PrimaryButton
        testID="venue-offer-settings-save"
        label={saving ? t('venueSettings.saving') : t('venueSettings.offers.save')}
        onPress={() => {
          submit().catch(() => undefined);
        }}
        disabled={saving}
        loading={saving}
      />
    </YStack>
  );
}
