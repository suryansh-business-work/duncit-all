import { useMemo } from 'react';
import { Alert, MenuItem, Stack, TextField } from '@mui/material';
import { buildSlotLabels } from '@duncit/slots';
import { SlotCalendar } from '@duncit/slots/mui';
import { bookingCalendarProps, formatStatementMoney, type BookingTile, type SpotsBounds } from '@duncit/utils';
import { usePricing } from '../../../../hooks/usePricing';
import { useDateFormat } from '../../../../utils/dateFormat';
import { useTranslation } from '../../../../i18n/useTranslation';
import type { CreatePodForm } from '../create-pod.types';
import BookingGuestFields from './BookingGuestFields';
import { useOfferCalendar } from './useOfferCalendar';

interface Props {
  form: CreatePodForm;
  venueId: string;
  /** The picked space, as the form stores it. */
  spaceLabel: string;
  /** The range the pod's spots (= the booking's guests) may take. */
  spots: SpotsBounds;
  /** The fewest guests the venue takes an offer for (0 = none). */
  minGuests?: number;
}

const DIRTY = { shouldDirty: true, shouldValidate: true } as const;

/**
 * The booking the host will offer the venue: a start and an end inside its
 * opening hours (days it is shut, or times already booked, cannot be picked),
 * then the guests from the venue's minimum. The window becomes the pod's window.
 * How the host pays for it, and what they ask of the venue, follow on the next
 * step (VenueOfferStep). Native twin: VenueOfferPicker.
 */
export default function VenueOfferPicker({ form, venueId, spaceLabel, spots, minGuests = 0 }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { currency } = usePricing();
  const calendar = useOfferCalendar(venueId, spaceLabel);
  const start = form.watch('pod_date_time');
  const end = form.watch('pod_end_date_time');
  const startIso = start ? start.toISOString() : null;
  const endIso = end ? end.toISOString() : '';
  const labels = useMemo(
    // The only whole-day tiles here are the days the venue closed itself.
    () => ({
      ...buildSlotLabels(t, 'mweb.slots'),
      wholeDay: t('mweb.createPod.venueTerms.closed'),
      availableSlots: t('mweb.createPod.bookingStart'),
    }),
    [t]
  );

  const setWindow = (from: string, to: string | null) => {
    // A slot id an older draft carried no longer applies once a window is picked.
    form.setValue('venue_slot_id', '', { shouldDirty: true });
    // End first: each write validates, and a start checked before its end is
    // stored keeps a "pick a time" error on a window that is already picked.
    form.setValue('pod_end_date_time', to ? new Date(to) : null, DIRTY);
    form.setValue('pod_date_time', new Date(from), DIRTY);
  };
  const pick = (tile: BookingTile) => setWindow(tile.start_at, calendar.endsFor(tile.start_at)[0] ?? null);
  const ends = calendar.endsFor(startIso);
  const timeError = form.formState.errors.pod_date_time?.message ?? form.formState.errors.pod_end_date_time?.message;

  return (
    <Stack spacing={2} data-testid="create-pod-venue-offer">
      {calendar.error ? (
        <Alert severity="error" data-testid="create-pod-calendar-error">{t('mweb.createPod.calendarLoadFailed')}</Alert>
      ) : (
        <SlotCalendar
          {...bookingCalendarProps({
            tiles: calendar.tiles,
            loading: calendar.loading,
            error: timeError,
            selectedId: startIso ?? '',
            onPick: pick,
            model: null,
            t,
            money: (value) => formatStatementMoney(value, currency),
          })}
          fmt={fmt}
          labels={labels}
        />
      )}
      {startIso && (
        <TextField
          select
          fullWidth
          data-testid="create-pod-booking-end"
          label={t('mweb.createPod.bookingEnd')}
          value={ends.includes(endIso) ? endIso : ''}
          onChange={(e) => setWindow(startIso, e.target.value)}
          helperText={ends.length ? t('mweb.createPod.bookingEndHint') : t('mweb.createPod.bookingNoEnd')}
          error={ends.length === 0}
        >
          {ends.map((option) => (
            <MenuItem key={option} value={option}>{fmt.formatTime(option)}</MenuItem>
          ))}
        </TextField>
      )}
      <BookingGuestFields form={form} spots={spots} minGuests={minGuests} />
      <Alert severity="info" data-testid="create-pod-offer-intro">
        {t('mweb.createPod.offer.intro')}
      </Alert>
    </Stack>
  );
}
