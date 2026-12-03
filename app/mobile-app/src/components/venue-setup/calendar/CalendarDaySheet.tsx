import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { DuncitDialog } from '@/components/DuncitDialog';
import { ToggleRow } from '@/components/ToggleRow';
import { DayNotes } from '@/components/venue-pricing/PricingDayParts';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { BookingDay } from '@/hooks/useVenueBookingCalendar';
import { toErrorMessage } from '@/utils/errors';

interface Props {
  /** 'yyyy-MM-dd'; null = closed. */
  dayKey: string | null;
  day: BookingDay | undefined;
  booked: boolean;
  blocked: boolean;
  holiday: boolean;
  /** Each write names the date it is for — the sheet only offers them while a date is open. */
  onBlocked: (dayKey: string, next: boolean) => Promise<void>;
  onHoliday: (dayKey: string, next: boolean) => Promise<void>;
  onClose: () => void;
}

/**
 * One date of the venue's calendar — the RN twin of the Partner app's
 * CalendarDayDrawer: block it, or mark it a holiday. No prices. What is
 * already booked that day is listed, and closing the date keeps it booked.
 */
export function CalendarDaySheet(props: Readonly<Props>) {
  const { dayKey, day, booked, blocked, holiday } = props;
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (write: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    write()
      .catch((e: unknown) => setError(toErrorMessage(e, t('partners.venueSetup.saveFailed'))))
      .finally(() => setBusy(false));
  };
  const close = () => {
    setError(null);
    props.onClose();
  };

  return (
    <DuncitDialog
      open={!!dayKey}
      onClose={close}
      testID="venue-calendar-day"
      title={t('partners.venueSetup.dayTitle')}
      subtitle={dayKey ? fmt.formatDay(dayKey) : undefined}
      closeLabel={t('partners.venueSetup.close')}
    >
      {dayKey ? (
        <YStack gap={12}>
          <DayNotes day={day} booked={booked} blocked={false} holiday={false} rate={null} />
          {error ? (
            <Text role="alert" testID="venue-calendar-day-error" fontSize={13} color="$danger">
              {error}
            </Text>
          ) : null}
          <ToggleRow
            testID="venue-calendar-day-block"
            label={t('venuePricing.day.block')}
            value={blocked}
            disabled={busy}
            onChange={(next) => run(() => props.onBlocked(dayKey, next))}
          />
          <ToggleRow
            testID="venue-calendar-day-holiday"
            label={t('venuePricing.day.holiday')}
            value={holiday}
            disabled={busy}
            onChange={(next) => run(() => props.onHoliday(dayKey, next))}
          />
          {booked ? (
            <Text testID="venue-calendar-day-kept" fontSize={12} color="$muted">
              {t('venuePricing.day.bookingsKept')}
            </Text>
          ) : null}
        </YStack>
      ) : null}
    </DuncitDialog>
  );
}
