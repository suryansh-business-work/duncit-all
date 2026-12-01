import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, LinearProgress, Stack, Tooltip, Typography, useMediaQuery } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { WebsiteExperienceCalendarEntry } from '@duncit/gql-types';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { EmptyState } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { dayTitle, monthTitle, monthWeeks, shiftMonth, weekdayNames } from '../../social-accounts-page/publish/calendar-grid';
import type { CalendarData } from '../queries';
import type { ExperienceSystem } from '../system';
import { entriesByDay, entryKey } from './calendar';
import CalendarDay, { EntryLink } from './CalendarDay';

type Entry = WebsiteExperienceCalendarEntry;

const NO_ENTRIES: readonly Entry[] = [];
const WEEK = { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' } as const;

interface GridProps {
  weeks: readonly string[][];
  month: string;
  today: string;
  byDay: Readonly<Record<string, Entry[]>>;
  path: string;
}

/** Seven columns of days. A table, not an ARIA grid: the days hold links. */
function MonthTable({ weeks, month, today, byDay, path }: Readonly<GridProps>) {
  return (
    <Box role="table" aria-label={monthTitle(month)} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
      <Box role="row" sx={{ ...WEEK, bgcolor: 'action.hover' }}>
        {weekdayNames(weeks.slice(0, 1).flat()).map((name) => (
          <Typography key={name} component="div" role="columnheader" variant="caption" sx={{ p: 0.75, textAlign: 'center', fontWeight: 600 }}>
            {name}
          </Typography>
        ))}
      </Box>
      {weeks.map((week) => (
        <Box key={week[0]} role="row" sx={WEEK}>
          {week.map((day) => (
            <CalendarDay key={day} day={day} today={today} inMonth={day.startsWith(month)} entries={byDay[day]} path={path} />
          ))}
        </Box>
      ))}
    </Box>
  );
}

/** On a phone, the month's days that have something, one under another. */
function Agenda({ month, byDay, path }: Readonly<Pick<GridProps, 'month' | 'byDay' | 'path'>>) {
  const days = Object.entries(byDay).filter(([day, entries]) => day.startsWith(month) && entries.length > 0);
  return (
    <Stack spacing={1.5}>
      {days.map(([day, entries]) => (
        <Box key={day} component="section" aria-label={dayTitle(day)}>
          <Typography variant="subtitle2">{dayTitle(day)}</Typography>
          <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
            {entries.map((entry) => (
              <EntryLink key={entryKey(entry)} entry={entry} path={path} />
            ))}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

/** A month of what shows on the websites, every day of it. */
export default function ExperienceCalendar({ system }: Readonly<{ system: ExperienceSystem }>) {
  const { t } = useTranslation();
  const { dayKey, now } = useDateFormat({ timeZoneAware: true });
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('md'));
  const today = dayKey(now());
  const [month, setMonth] = useState(today.slice(0, 7));
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const days = useMemo(() => weeks.flat(), [weeks]);
  const { data, loading, error } = useQuery<CalendarData>(system.documents.calendar, { variables: { from: days[0], to: days.at(-1) }, fetchPolicy: 'cache-and-network' });
  const entries = data?.entries ?? NO_ENTRIES;
  const byDay = useMemo(() => entriesByDay(entries, days, dayKey), [dayKey, days, entries]);

  return (
    <Stack spacing={1.5} data-testid="experience-calendar">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Tooltip title={t('marketing.social.previousMonth')}>
          <DuncitIconButton aria-label={t('marketing.social.previousMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeftIcon />
          </DuncitIconButton>
        </Tooltip>
        <Typography variant="h6" component="h2" aria-live="polite" sx={{ minWidth: 170, textAlign: 'center' }}>
          {monthTitle(month)}
        </Typography>
        <Tooltip title={t('marketing.social.nextMonth')}>
          <DuncitIconButton aria-label={t('marketing.social.nextMonth')} onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRightIcon />
          </DuncitIconButton>
        </Tooltip>
        <DuncitButton size="small" variant="outlined" onClick={() => setMonth(today.slice(0, 7))}>
          {t('marketing.social.today')}
        </DuncitButton>
      </Stack>
      {loading && !data && <LinearProgress aria-label={t('marketing.websiteExperience.loading')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {data && entries.length === 0 && <EmptyState compact title={t('marketing.websiteExperience.calendar.empty')} />}
      {phone ? <Agenda month={month} byDay={byDay} path={system.path} /> : <MonthTable weeks={weeks} month={month} today={today} byDay={byDay} path={system.path} />}
    </Stack>
  );
}
