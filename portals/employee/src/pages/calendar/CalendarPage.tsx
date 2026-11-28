import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { formatMonthKey, monthKeyOf, shiftMonthKey } from '@duncit/utils';
import AgendaList from './AgendaList';
import MonthGrid from './MonthGrid';
import { MY_HR_CALENDAR, type MyHrCalendarData, type MyHrCalendarVars } from './queries';
import { useMonthParam } from './useMonthParam';

const layout = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 2fr) minmax(0, 3fr)' }, alignItems: 'start' };

/** Employee > My Calendar: a month of holidays, leave, paydays and target due dates. The month is in the URL (?month=YYYY-MM). */
export default function CalendarPage() {
  const { t, locale } = useTranslation();
  const { month, start, setMonth } = useMonthParam();
  const { data, loading, error } = useQuery<MyHrCalendarData, MyHrCalendarVars>(MY_HR_CALENDAR, {
    variables: { month },
    fetchPolicy: 'cache-and-network',
  });
  const calendar = data?.myHrCalendar.month === month ? data.myHrCalendar : null;
  const title = formatMonthKey(month, locale);
  const thisMonth = monthKeyOf(new Date());

  return (
    <Stack spacing={3}>
      <PageHeader title={t('employeeSelf.calendar.title')} subtitle={t('employeeSelf.calendar.subtitle')} />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <DuncitIconButton aria-label={t('employeeSelf.calendar.prev')} onClick={() => setMonth(shiftMonthKey(month, -1))} data-testid="calendar-prev">
          <ChevronLeftIcon />
        </DuncitIconButton>
        <Typography variant="h6" component="h2" aria-live="polite" sx={{ minWidth: 0 }} data-testid="calendar-month">
          {title}
        </Typography>
        <DuncitIconButton aria-label={t('employeeSelf.calendar.next')} onClick={() => setMonth(shiftMonthKey(month, 1))} data-testid="calendar-next">
          <ChevronRightIcon />
        </DuncitIconButton>
        {month !== thisMonth && (
          <DuncitButton size="small" onClick={() => setMonth(thisMonth)} data-testid="calendar-today">
            {t('employeeSelf.calendar.today')}
          </DuncitButton>
        )}
      </Stack>
      <QueryGuard loading={loading && !calendar} error={calendar ? undefined : error} errorText={t('employeeSelf.calendar.loadFailed')}>
        {calendar && (
          <Box sx={layout}>
            <SectionCard title={title}>
              <MonthGrid month={month} start={start} events={calendar.events} weeklyOffs={calendar.weekly_off_days} />
            </SectionCard>
            <SectionCard title={t('employeeSelf.calendar.agendaTitle')}>
              <AgendaList events={calendar.events} />
            </SectionCard>
          </Box>
        )}
      </QueryGuard>
    </Stack>
  );
}
