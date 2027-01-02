import { useMemo } from 'react';
import { format } from 'date-fns';
import { Text, YStack } from 'tamagui';
import { buildSlotLabels } from '@duncit/slots';
import {
  bookingCalendarProps,
  formatStatementMoney,
  type BookingTile,
  type SpotsBounds,
} from '@duncit/utils';

import { FieldErrorText } from '@/components/Field';
import { SlotCalendar } from '@/components/slots';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useOfferCalendar } from '@/hooks/useOfferCalendar';
import { useTranslation } from '@/hooks/useTranslation';
import { parseDateTimeText } from '../../create-pod.form';
import { usePodMinAdvanceRule } from '../../PodMinAdvance';
import type { CreatePodForm } from '../../create-pod.types';
import { BookingEndPicker } from './BookingEndPicker';
import { BookingGuestFields } from './BookingGuestFields';

interface Props {
  form: CreatePodForm;
  venueId: string;
  /** The picked space, as the form stores it. */
  spaceLabel: string;
  currencySymbol: string;
  /** The range the pod's spots (= the offer's guests) may take. */
  spots: SpotsBounds;
  /** The fewest guests the venue takes an offer for (0 = none). */
  minGuests: number;
}

const DIRTY = { shouldDirty: true, shouldValidate: true } as const;

/**
 * The booking the host will offer the venue: a start and an end inside its
 * opening hours (days it is shut, or times already booked, cannot be picked),
 * then the guests from the venue's minimum. The window becomes the pod's window.
 * How the host pays for it, and what they ask of the venue, follow on the next
 * step (VenueOfferStep). mWeb twin: VenueOfferPicker.
 */
export function VenueOfferPicker({
  form,
  venueId,
  spaceLabel,
  currencySymbol,
  spots,
  minGuests,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  // Read from the host's first allowed day, so every earlier day is disabled.
  const firstDay = usePodMinAdvanceRule()?.day;
  const calendar = useOfferCalendar(venueId, spaceLabel, firstDay);
  const startIso = parseDateTimeText(form.watch('pod_date_time_text'))?.toISOString() ?? null;
  const endIso = parseDateTimeText(form.watch('pod_end_date_time_text'))?.toISOString() ?? '';
  const labels = useMemo(
    // The only whole-day tiles here are the days the venue closed itself.
    () => ({
      ...buildSlotLabels(t, 'mweb.slots'),
      wholeDay: t('mweb.createPod.venueTerms.closed'),
      availableSlots: t('mweb.createPod.bookingStart'),
    }),
    [t],
  );

  // The schedule boxes are typed in the admin's pattern, so a window is
  // written back in that same shape (as a picked slot always was).
  const setWindow = (from: string, to: string | null) => {
    // A slot id an older draft carried no longer applies once a window is picked.
    form.setValue('venue_slot_id', '', { shouldDirty: true });
    // End first: each write validates, and a start checked before its end is
    // stored keeps a "pick a time" error on a window that is already picked.
    form.setValue(
      'pod_end_date_time_text',
      to ? format(new Date(to), fmt.dateTimeInputFormat) : '',
      DIRTY,
    );
    form.setValue('pod_date_time_text', format(new Date(from), fmt.dateTimeInputFormat), DIRTY);
  };
  const pick = (tile: BookingTile) =>
    setWindow(tile.start_at, calendar.endsFor(tile.start_at)[0] ?? null);
  const errors = form.formState.errors;
  // With no start picked, the (hidden) start box's typed-format error would
  // read as nonsense under a calendar: ask for a time instead.
  const timeError = startIso
    ? (errors.pod_date_time_text?.message ?? errors.pod_end_date_time_text?.message)
    : errors.pod_date_time_text && t('mweb.createPod.validation.bookingRequired');

  return (
    <YStack gap={16} testID="create-pod-venue-offer">
      {calendar.failed ? (
        // With no calendar there is no date to pick, so this is what a blocked
        // step's "Show me" has to reach.
        <FieldErrorText testID="create-pod-calendar-error" fontSize={13}>
          {t('mweb.createPod.calendarLoadFailed')}
        </FieldErrorText>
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
            money: (value) => formatStatementMoney(value, currencySymbol),
          })}
          fmt={fmt}
          labels={labels}
        />
      )}
      {startIso ? (
        <BookingEndPicker
          ends={calendar.endsFor(startIso)}
          endIso={endIso}
          onPick={(end) => setWindow(startIso, end)}
        />
      ) : null}
      <BookingGuestFields form={form} spots={spots} minGuests={minGuests} />
      <Text testID="create-pod-offer-intro" fontSize={13} color="$muted">
        {t('mweb.createPod.offer.intro')}
      </Text>
    </YStack>
  );
}
