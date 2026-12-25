import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '../i18n';
import type { NotetakerMeetingDetail } from '../operations';

/** The words for each event the server names; an event it adds later shows as it is named. */
const KNOWN_ACTIONS = new Set(['SCHEDULED', 'CONSENT', 'JOIN', 'ADMITTED', 'LEFT', 'STOPPED', 'FAILED', 'RETRIED', 'NOTES_EDITED', 'REVIEWED', 'SAVED_TO_CRM', 'CANCELLED', 'DELIVERED', 'DELIVERY_FAILED', 'DELIVERY_RETRIED', 'DELIVERY_CANCELLED', 'SHARED', 'ALERTED', 'CALENDAR_UPDATED', 'CALENDAR_CANCELLED', 'RECORDING_PLAYED', 'RECORDING_DOWNLOADED']);

/** The Activity tab: what happened to the meeting, by whom, newest last. */
export default function ActivityPanel({ events }: Readonly<{ events: NotetakerMeetingDetail['events'] }>) {
  const { t } = useTranslation();
  if (events.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('notetaker.activity.empty')}
      </Typography>
    );
  }
  return (
    <List dense disablePadding aria-label={t('notetaker.tab.activity')} data-testid="notetaker-activity">
      {events.map((event, index) => (
        <ListItem key={`${event.at}-${event.action}-${index}`} disableGutters>
          <ListItemText
            primary={[KNOWN_ACTIONS.has(event.action) ? t(`notetaker.activity.action.${event.action}`) : event.action, event.note].filter(Boolean).join(' — ')}
            secondary={[formatDateTime(event.at), event.by].filter(Boolean).join(' · ')}
          />
        </ListItem>
      ))}
    </List>
  );
}
