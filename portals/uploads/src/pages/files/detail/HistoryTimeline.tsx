import { List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { MEDIA_ACTION, MEDIA_SURFACE, vocabularyColors, vocabularyLabel, type Translate } from '../../../lib/labels';
import type { FileEvent } from './queries';

const ACTION_COLORS = vocabularyColors(MEDIA_ACTION);

/** Where a step came from: its origin host and surface, either of which may be unknown. */
export function eventPlace(event: Pick<FileEvent, 'origin' | 'surface'>, t: Translate): string {
  const parts = [event.origin, event.surface ? vocabularyLabel(MEDIA_SURFACE, event.surface, t) : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : t('uploads.common.unknown');
}

/** Everything that happened to the file, oldest first: who did it, from where, when, and their note. */
export default function HistoryTimeline({ events }: Readonly<{ events: readonly FileEvent[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const title = t('uploads.history.title');

  return (
    <Stack spacing={1} data-testid="uploads-history">
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      {events.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('uploads.history.empty')}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={title}>
          {events.map((event, index) => (
            <ListItem key={event.id} divider={index < events.length - 1} disableGutters sx={{ alignItems: 'flex-start' }}>
              <ListItemText
                primary={
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <StatusChip status={event.action} colorMap={ACTION_COLORS} label={vocabularyLabel(MEDIA_ACTION, event.action, t)} />
                    <Typography variant="body2">{event.actor?.name || t('uploads.history.system')}</Typography>
                  </Stack>
                }
                secondary={
                  <>
                    <Typography component="span" variant="caption" sx={{ display: 'block' }}>
                      {t('uploads.history.where', { vars: { place: eventPlace(event, t), when: formatDateTime(event.at) } })}
                    </Typography>
                    {event.note ? (
                      <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.primary' }}>
                        {event.note}
                      </Typography>
                    ) : null}
                  </>
                }
              />
            </ListItem>
          ))}
        </List>
      )}
    </Stack>
  );
}
