import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { HR_CALENDAR_EVENT_KIND_KEYS, dayKeyOf, monthKeyOf } from '@duncit/utils';
import { MY_HR_CALENDAR, type CalendarEvent, type MyHrCalendarData, type MyHrCalendarVars } from '../calendar';
import { calendarEventText } from '../calendar/calendar-event-text';
import DashCard from './DashCard';

/** The kinds this card looks ahead to. */
const AHEAD: ReadonlySet<CalendarEvent['kind']> = new Set<CalendarEvent['kind']>(['HOLIDAY', 'PAYDAY']);

/** The next holiday or payday left this month, from the same month read as My Calendar. */
export default function NextDateCard() {
  const { t, locale } = useTranslation();
  const now = new Date();
  const today = dayKeyOf(now);
  const { data, loading, error } = useQuery<MyHrCalendarData, MyHrCalendarVars>(MY_HR_CALENDAR, {
    variables: { month: monthKeyOf(now) },
    fetchPolicy: 'cache-and-network',
  });
  const next =
    data?.myHrCalendar.events
      .filter((event) => AHEAD.has(event.kind) && event.end_date >= today)
      .sort((a, b) => a.start_date.localeCompare(b.start_date))[0] ?? null;

  return (
    <DashCard
      title={t('employeeSelf.dashboard.next.title')}
      icon={<EventIcon color="primary" />}
      to="/calendar"
      linkLabel={t('employeeSelf.dashboard.next.open')}
      testId="dash-next"
      loading={loading && !data}
      error={data ? undefined : error}
      empty={!next}
      emptyText={t('employeeSelf.dashboard.next.empty')}
    >
      {next && (
        <Stack spacing={0.5}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(HR_CALENDAR_EVENT_KIND_KEYS[next.kind])}
          </Typography>
          <Typography variant="subtitle1" component="p" sx={{ fontWeight: 'fontWeightBold' }}>
            {calendarEventText(t, locale, next).title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('employeeSelf.dashboard.next.on', { vars: { date: formatDay(next.start_date) } })}
          </Typography>
        </Stack>
      )}
    </DashCard>
  );
}
