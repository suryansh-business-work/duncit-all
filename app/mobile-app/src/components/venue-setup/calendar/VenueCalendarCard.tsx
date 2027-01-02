import { useMemo, useState } from 'react';
import { addMonths, endOfMonth, startOfMonth } from 'date-fns';
import { toggleDayKey } from '@duncit/utils';

import { dayKeyOf } from '@/components/venue-availability/availability-grid';
import { PricingCalendarCard } from '@/components/venue-pricing/PricingCalendarCard';
import { isBookedDay } from '@/components/venue-pricing/pricing-calendar';
import { savedToInput } from '@/forms/venue-pricing';
import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenueBookingCalendar } from '@/hooks/useVenueBookingCalendar';
import { useVenuePricing } from '@/hooks/useVenuePricing';
import { graphqlRequest } from '@/services/graphql.client';
import { appNow } from '@/utils/app-formatter';
import { fireAndForget } from '@/utils/fire-and-forget';
import { CalendarDaySheet } from './CalendarDaySheet';

/** `days` with `day` in it (`present`) or not — sorted, never twice. */
export const withDayKey = (days: readonly string[], day: string, present: boolean): string[] =>
  days.includes(day) === present ? [...days] : toggleDayKey(days, day);

interface Props {
  venueId: string;
  /** The venue's holidays, from its settings. */
  holidays: readonly string[];
  /** Re-reads the venue (its holidays live in its settings). */
  onVenueChanged: () => void;
}

/**
 * Venue Options › Calendar — the RN twin of the Partner app's VenueCalendar:
 * the month's bookings, blocked dates and holidays, no prices. A date opens a
 * sheet that blocks it (written into the saved pricing, everything else kept)
 * or marks it a holiday (the venue's settings); what is booked stays booked.
 */
export function VenueCalendarCard({ venueId, holidays, onVenueChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const now = appNow();
  const todayKey = dayKeyOf(now);
  const [anchor, setAnchor] = useState(() => startOfMonth(now));
  const [selected, setSelected] = useState<string | null>(null);
  const from = dayKeyOf(startOfMonth(anchor));
  const calendar = useVenueBookingCalendar(venueId, from, dayKeyOf(endOfMonth(anchor)));
  const pricingModule = useVenuePricing(venueId);
  const blockedDates = pricingModule.pricing?.blocked_dates;
  const blocked = useMemo(() => new Set(blockedDates ?? []), [blockedDates]);
  const holidaySet = useMemo(() => new Set(holidays), [holidays]);
  const day = selected ? calendar.days.get(selected) : undefined;

  const reloadMonth = () => fireAndForget(calendar.refetch());
  const setBlocked = async (dayKey: string, next: boolean) => {
    const { pricing } = pricingModule;
    // The block is written into the saved pricing, so without it there is nothing to write to.
    if (!pricing) throw new Error(t('partners.venueSetup.loadFailed'));
    await pricingModule.save(
      savedToInput(pricing, { blocked_dates: withDayKey(pricing.blocked_dates, dayKey, next) }),
    );
    reloadMonth();
  };
  const setHoliday = async (dayKey: string, next: boolean) => {
    await graphqlRequest(
      UpdateVenueSettingsDocument,
      { venue_doc_id: venueId, input: { holidays: withDayKey(holidays, dayKey, next) } },
      { auth: true },
    );
    onVenueChanged();
    reloadMonth();
  };

  return (
    <>
      <PricingCalendarCard
        flat
        title={t('partners.venueSetup.calendarTitle')}
        hint={t('partners.venueSetup.calendarHint')}
        anchor={anchor}
        onShift={(direction) => setAnchor((value) => addMonths(value, direction))}
        canGoPrev={from > dayKeyOf(startOfMonth(now))}
        modelLabel={null}
        pricing={null}
        days={calendar.days}
        blocked={blocked}
        holidays={holidaySet}
        todayKey={todayKey}
        selectedDay={selected}
        onPickDay={setSelected}
        isLoading={calendar.isLoading}
        error={calendar.error ?? pricingModule.error}
      />
      <CalendarDaySheet
        dayKey={selected}
        day={day}
        booked={isBookedDay(day)}
        blocked={!!selected && blocked.has(selected)}
        holiday={!!selected && holidaySet.has(selected)}
        onBlocked={setBlocked}
        onHoliday={setHoliday}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
