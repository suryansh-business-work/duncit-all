import { Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { HR_CALENDAR_EVENT_KIND_KEYS } from '@duncit/utils';
import { dayRange } from '../../lib/hr-format';
import { calendarEventText } from './calendar-event-text';
import type { CalendarEvent } from './queries';

/** The month's events in date order, each with its dates, its kind and what it means for me. */
export default function AgendaList({ events }: Readonly<{ events: readonly CalendarEvent[] }>) {
  const { t, locale } = useTranslation();
  if (events.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="calendar-agenda-empty">
        {t('employeeSelf.calendar.agendaEmpty')}
      </Typography>
    );
  }
  return (
    <List disablePadding aria-label={t('employeeSelf.calendar.agendaTitle')} data-testid="calendar-agenda">
      {events.map((event) => {
        const text = calendarEventText(t, locale, event);
        return (
          <ListItem key={`${event.kind}|${event.start_date}|${event.end_date}|${text.title}`} disableGutters divider alignItems="flex-start">
            <ListItemText
              primary={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="body2" component="span" sx={{ fontWeight: 'fontWeightMedium' }}>
                    {text.title}
                  </Typography>
                  <Chip size="small" variant="outlined" label={t(HR_CALENDAR_EVENT_KIND_KEYS[event.kind])} />
                </Stack>
              }
              secondary={[dayRange(t, event.start_date, event.end_date), text.detail].filter(Boolean).join(' · ')}
            />
          </ListItem>
        );
      })}
    </List>
  );
}
