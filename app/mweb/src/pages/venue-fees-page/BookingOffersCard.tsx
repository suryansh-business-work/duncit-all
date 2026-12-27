import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Card, CardContent, Stack } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import SectionHeader from '../../components/SectionHeader';
import { notifySuccess } from '../../components/notify';
import { BookingOffersForm, toBookingOffersInput, toBookingOffersValues, type BookingOffersValues } from './booking-offers-form';
import { UPDATE_VENUE_BOOKING_OFFERS, type FeesVenue } from './queries';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  venue: FeesVenue;
  /** Re-reads the venue after a save — what is in effect may have moved. */
  onSaved: () => Promise<unknown>;
}

/** Fees & Minimum Spend > Booking offers & minimum spend, for the venue picked in the frame. */
export default function BookingOffersCard({ venue, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [save, saveState] = useMutation(UPDATE_VENUE_BOOKING_OFFERS);
  const [apiError, setApiError] = useState<string | null>(null);

  // Keyed off the stored VALUES, not the object a refetch hands back fresh.
  // Every stored setting goes in: one left out would be saved back as off.
  // Compared as text, so a re-read of the same settings keeps what is typed.
  const stored = JSON.stringify(toBookingOffersValues(venue.settings?.offers));
  const initialValues = useMemo<BookingOffersValues>(() => JSON.parse(stored), [stored]);

  const submit = async (values: BookingOffersValues) => {
    setApiError(null);
    try {
      await save({ variables: { venue_doc_id: venue.id, input: { offers: toBookingOffersInput(values) } } });
      notifySuccess(t('venueSettings.offers.saved'));
      await onSaved();
    } catch (saveError) {
      setApiError(parseApiError(saveError));
    }
  };

  return (
    <Card sx={{ overflow: 'visible' }} data-testid="booking-offers-card">
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Stack spacing={1.5}>
          <SectionHeader testId="booking-offers-header" title={t('venueSettings.offers.title')} />
          <BookingOffersForm
            initialValues={initialValues}
            effective={{ min_guests: venue.offer_min_guests, response_hours: venue.offer_response_hours }}
            saving={saveState.loading}
            error={apiError}
            onSubmit={submit}
          />
        </Stack>
      </CardContent>
    </Card>
  );
}
