import { useMemo, useState } from 'react';
import { format, parse } from 'date-fns';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { slotCoversDay } from '@duncit/slots';
import AvailabilityCalendar from '../AvailabilityCalendar';
import CalendarLegend from '../CalendarLegend';
import MonthNavigator from '../MonthNavigator';
import { viewRange } from '../calendar-period';
import { useVenueSlots } from '../useVenueSlots';
import { holidaysWith, pricingWithBlocked } from '../pricing/calendar/day-edits';
import { usePricingModule } from '../pricing/usePricingModule';
import CalendarDayDrawer from './CalendarDayDrawer';

const YMD = 'yyyy-MM-dd';

interface Props {
  venueId: string;
  holidays: string[];
  /** Re-reads the venue (its holidays live in its settings). */
  onVenueChanged: () => Promise<unknown>;
}

/**
 * The venue's month at a glance: its bookings (and any slot rows it still
 * has), blocked dates and holidays — no prices. A date opens a drawer that
 * blocks it or marks it a holiday; what is already booked that day is kept.
 */
export default function VenueCalendar({ venueId, holidays, onVenueChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState(() => new Date());
  const [selected, setSelected] = useState<string | null>(null);
  const range = useMemo(() => viewRange('month', anchor), [anchor]);
  const slots = useVenueSlots(venueId, range);
  const pricingModule = usePricingModule(venueId);
  const blockedDates = pricingModule.pricing?.blocked_dates ?? [];
  const selectedDate = selected ? parse(selected, YMD, new Date()) : null;
  const hasBookings =
    !!selectedDate && slots.slots.some((slot) => slot.status === 'BOOKED' && slotCoversDay(slot, selectedDate));

  const setBlocked = async (ymd: string, next: boolean) => {
    // The block is written into the saved pricing, so without it there is nothing to write to — say so.
    if (!pricingModule.pricing) throw new Error(t('partners.venueSetup.loadFailed'));
    await pricingModule.save(pricingWithBlocked(pricingModule.pricing, ymd, next));
  };
  const setHoliday = async (ymd: string, next: boolean) => {
    await pricingModule.saveHolidays(holidaysWith(holidays, ymd, next));
    await onVenueChanged();
  };

  return (
    // On a phone the month sits on the page itself; wider screens keep the panel.
    <Card
      variant="outlined"
      sx={(theme) => ({ [theme.breakpoints.down('md')]: { border: 0, backgroundColor: 'transparent', boxShadow: 'none' } })}
      data-testid="venue-calendar"
    >
      <CardContent sx={{ p: { xs: 0, md: 2 }, '&:last-child': { pb: { xs: 0, md: 3 } } }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 2 }}
        >
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 900 }}>
            {t('partners.venueSetup.calendarTitle')}
          </Typography>
          <MonthNavigator anchor={anchor} range={range} onChange={setAnchor} />
        </Stack>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mb: 2 }} data-testid="venue-calendar-hint">
          {t('partners.venueSetup.calendarHint')}
        </Typography>
        {slots.error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {slots.error.message}
          </Alert>
        )}
        <AvailabilityCalendar
          month={anchor}
          slots={slots.slots}
          selectedDate={selectedDate}
          onSelect={(date) => setSelected(format(date, YMD))}
          holidays={holidays}
          renderDayFooter={(key) =>
            blockedDates.includes(key) ? (
              <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 800 }}>
                {t('partners.venueSetup.blocked')}
              </Typography>
            ) : null
          }
        />
        <CalendarLegend />
      </CardContent>
      <CalendarDayDrawer
        ymd={selected}
        blocked={!!selected && blockedDates.includes(selected)}
        holiday={!!selected && holidays.includes(selected)}
        hasBookings={hasBookings}
        onClose={() => setSelected(null)}
        onBlocked={setBlocked}
        onHoliday={setHoliday}
      />
    </Card>
  );
}
