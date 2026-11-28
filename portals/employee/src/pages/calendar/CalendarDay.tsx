import { createContext, useContext } from 'react';
import { Badge } from '@mui/material';
import { PickerDay, type PickerDayProps } from '@mui/x-date-pickers/PickerDay';
import { dayKeyOf } from '@duncit/utils';

export interface CalendarMarks {
  /** Day keys (YYYY-MM-DD) that have at least one event. */
  eventDays: ReadonlySet<string>;
  /** 0 = Sunday … 6 = Saturday, from the HR leave settings. */
  weeklyOffs: readonly number[];
}

/** Handed to the month grid's day cells; a context, because the picker builds each cell itself. */
export const CalendarMarksContext = createContext<CalendarMarks>({ eventDays: new Set(), weeklyOffs: [] });

/** A day of the month grid: a dot when something is on, greyed when it is a weekly off. */
export default function CalendarDay(props: PickerDayProps) {
  const { eventDays, weeklyOffs } = useContext(CalendarMarksContext);
  const { day, outsideCurrentMonth } = props;
  const date = new Date(day.valueOf());
  const marked = !outsideCurrentMonth && eventDays.has(dayKeyOf(date));
  const off = weeklyOffs.includes(date.getDay());

  return (
    <Badge overlap="circular" variant="dot" color="primary" invisible={!marked} data-testid={marked ? `calendar-mark-${dayKeyOf(date)}` : undefined}>
      {/* text.secondary rather than text.disabled: the day is still a day, and its number must stay readable (WCAG 1.4.3). */}
      <PickerDay {...props} sx={off ? { color: 'text.secondary', bgcolor: 'action.hover' } : undefined} />
    </Badge>
  );
}
