import { List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DELIVERY_COLORS, STATE_KEYS, labelOf } from './deliveryHelpers';
import type { DeliveryMessage } from './queries';

/**
 * Every state the message passed through, oldest first, and what said so:
 * a webhook receipt, the reconciler, a replay, the send itself, or a time the
 * record kept with no event behind it.
 */
export default function DrawerTimeline({ entries }: Readonly<{ entries: DeliveryMessage['timeline'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();

  if (entries.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('waDelivery.drawer.noTimeline')}
      </Typography>
    );
  }

  return (
    <List dense disablePadding aria-label={t('waDelivery.drawer.timeline')}>
      {entries.map((entry) => (
        <ListItem key={`${entry.state}-${entry.at}-${entry.source}`} disableGutters divider>
          <ListItemText
            primary={
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <StatusChip status={entry.state} colorMap={DELIVERY_COLORS} label={labelOf(t, STATE_KEYS, entry.state)} />
                <Typography variant="body2">{formatDateTime(entry.at)}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {entry.source}
                </Typography>
              </Stack>
            }
            secondary={entry.detail || undefined}
          />
        </ListItem>
      ))}
    </List>
  );
}
