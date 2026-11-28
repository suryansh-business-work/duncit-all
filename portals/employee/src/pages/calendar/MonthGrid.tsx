import { useMemo } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { useTranslation } from '@duncit/app-settings';
import CalendarDay, { CalendarMarksContext } from './CalendarDay';
import { eventDayKeys } from './calendar-days';
import type { CalendarEvent } from './queries';

interface Props {
  month: string;
  start: Date;
  events: readonly CalendarEvent[];
  weeklyOffs: readonly number[];
}

/** The picker draws its own month title and arrows; this page's header owns the month (it is in the URL). */
const NoHeader = () => null;
const swatch = (theme: Theme) => theme.spacing(1.5);
const legendDot = { width: swatch, height: swatch, borderRadius: '50%', bgcolor: 'primary.main' };
const legendOff = { width: swatch, height: swatch, borderRadius: 0.5, bgcolor: 'action.hover', border: 1, borderColor: 'divider' };

/** The month as a grid: a dot on each day with something on, weekly offs shaded. Read-only — the agenda carries the detail. */
export default function MonthGrid({ month, start, events, weeklyOffs }: Readonly<Props>) {
  const { t } = useTranslation();
  const marks = useMemo(() => ({ eventDays: eventDayKeys(events, month), weeklyOffs }), [events, month, weeklyOffs]);

  return (
    <Stack spacing={1}>
      <CalendarMarksContext.Provider value={marks}>
        <DateCalendar
          key={month}
          referenceDate={start}
          value={null}
          views={['day']}
          readOnly
          slots={{ calendarHeader: NoHeader, day: CalendarDay }}
          sx={{ mx: 'auto', height: 'auto' }}
        />
      </CalendarMarksContext.Provider>
      <Stack direction="row" spacing={2} sx={{ justifyContent: 'center' }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Box sx={legendDot} aria-hidden />
          <Typography variant="caption">{t('employeeSelf.calendar.legendEvent')}</Typography>
        </Stack>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <Box sx={legendOff} aria-hidden />
          <Typography variant="caption">{t('employeeSelf.calendar.legendOff')}</Typography>
        </Stack>
      </Stack>
    </Stack>
  );
}
