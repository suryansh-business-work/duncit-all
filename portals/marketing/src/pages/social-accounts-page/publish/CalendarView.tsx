import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, LinearProgress, Stack, useMediaQuery } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialPlatform } from '../queries';
import { SOCIAL_CALENDAR, platformVariables, type SocialCalendarItem } from '../publish.queries';
import { isNarrowed, passes, type PlannerFilters } from '../planner/filters/filters';
import { usePlanner, type PlannerPost } from '../planner/planner';
import CalendarAgenda from './CalendarAgenda';
import CalendarHeader from './CalendarHeader';
import CalendarTable from './CalendarTable';
import { dayTitle, gridRange, monthTitle, shift, unitWeeks, type CalendarUnit } from './calendar-grid';

const AGENDA_EMPTY: Record<CalendarUnit, string> = {
  MONTH: 'marketing.social.calendarEmpty',
  WEEK: 'marketing.social.calendarEmptyWeek',
  DAY: 'marketing.social.calendarEmptyDay',
};

interface Props {
  /** A day's "+" was pressed: start a post dated that day. */
  onAdd: (day: string, today: string) => void;
  onOpen: (item: SocialCalendarItem) => void;
  /** Only what goes (or went) to this network; absent or null for every network. */
  platform?: SocialPlatform | null;
  /** What else narrows the calendar; absent, everything shows. */
  filters?: PlannerFilters;
  /** Told the posts on screen each time they change. */
  onShown?: (posts: PlannerPost[]) => void;
}

const NO_ITEMS: SocialCalendarItem[] = [];

/**
 * The content calendar: every post written here and every post read back from
 * the networks, on the day it went (or goes) out, in the admin's time zone —
 * a month, a week or a day at a time.
 */
export default function CalendarView({ onAdd, onOpen, platform, filters, onShown }: Readonly<Props>) {
  const { t } = useTranslation();
  const minScore = usePlanner()?.minScore ?? 0;
  const { dayKey, formatDay, now } = useDateFormat({ timeZoneAware: true });
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('md'));
  const today = dayKey(now());
  const [unit, setUnit] = useState<CalendarUnit>('MONTH');
  const [anchor, setAnchor] = useState(today);
  const month = anchor.slice(0, 7);
  const weeks = useMemo(() => unitWeeks(unit, anchor), [unit, anchor]);
  const { data, loading, error } = useQuery<{ socialCalendar: SocialCalendarItem[] }>(SOCIAL_CALENDAR, {
    variables: { ...gridRange(weeks), ...platformVariables(platform) },
    fetchPolicy: 'cache-and-network',
  });

  const items = useMemo(() => {
    const all = data?.socialCalendar ?? NO_ITEMS;
    const shown = filters ? all.filter((item) => passes(item, filters, minScore)) : [...all];
    shown.sort((a, b) => a.at.localeCompare(b.at));
    return shown;
  }, [data, filters, minScore]);
  useEffect(() => onShown?.(items), [items, onShown]);

  const byDay = useMemo(() => {
    const days = new Map<string, SocialCalendarItem[]>();
    for (const item of items) {
      const key = dayKey(item.at);
      days.set(key, [...(days.get(key) ?? []), item]);
    }
    return days;
  }, [dayKey, items]);

  // A week's row always starts on its Monday, so the first key of the first row names the week.
  const titles: Record<CalendarUnit, () => string> = {
    MONTH: () => monthTitle(month),
    WEEK: () => t('marketing.social.weekOf', { vars: { date: formatDay(weeks[0][0]) } }),
    DAY: () => formatDay(anchor),
  };
  const title = titles[unit]();
  const add = (day: string) => onAdd(day, today);
  // The month's padding days belong to the neighbouring months; a week or a day is all its own.
  const agendaDays = unit === 'MONTH' ? weeks.flat().filter((day) => day.startsWith(month)) : weeks.flat();
  const emptyText = filters && isNarrowed(filters) ? t('marketing.planner.nothingMatches') : t(AGENDA_EMPTY[unit]);
  const agenda = <CalendarAgenda days={agendaDays} byDay={byDay} onOpen={onOpen} emptyText={emptyText} />;

  const body = () => {
    if (unit === 'DAY') {
      return (
        <Stack spacing={1.5} data-testid="social-calendar-day">
          {anchor >= today && (
            <Box>
              <DuncitButton size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => add(anchor)} data-testid={`social-calendar-add-${anchor}`}>
                {t('marketing.social.addPostOn', { vars: { day: dayTitle(anchor) } })}
              </DuncitButton>
            </Box>
          )}
          {agenda}
        </Stack>
      );
    }
    if (phone) return agenda;
    return (
      <CalendarTable
        title={title}
        weeks={weeks}
        month={unit === 'MONTH' ? month : undefined}
        today={today}
        byDay={byDay}
        onAdd={add}
        onOpen={onOpen}
      />
    );
  };

  return (
    <Stack spacing={1.5} data-testid="social-calendar">
      <CalendarHeader
        unit={unit}
        title={title}
        onUnit={setUnit}
        onStep={(by) => setAnchor(shift(unit, anchor, by))}
        onToday={() => setAnchor(today)}
      />
      {loading && !data && <LinearProgress />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {body()}
    </Stack>
  );
}
