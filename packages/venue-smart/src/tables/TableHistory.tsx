import { Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { venueTableStatusKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { TableHistoryLine } from './tables.documents';

/** The table's recent activity, newest first as the server sends it: "Set to Occupied" for a status change, else the kind's own words. */
export default function TableHistory({ history }: Readonly<{ history: readonly TableHistoryLine[] }>) {
  const { t } = useFloorCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const text = (entry: TableHistoryLine) =>
    entry.kind === 'STATUS_CHANGED' && entry.to_status
      ? t('venueSmartFloor.history.setTo', { vars: { status: t(venueTableStatusKey(entry.to_status)) } })
      : t(`venueSmartFloor.history.${entry.kind}`);
  return (
    <Stack spacing={1} data-testid="table-history">
      <Typography variant="h6" component="h2">
        {t('venueSmartFloor.history.heading')}
      </Typography>
      {history.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="table-history-empty">
          {t('venueSmartFloor.history.empty')}
        </Typography>
      ) : (
        <Stack component="ol" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {history.map((entry, index) => (
            <li key={`${entry.at}-${index}`} data-testid={`table-history-${index}`}>
              <Typography>{text(entry)}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('venueSmartFloor.history.by', { vars: { who: entry.actor_label, when: formatDateTime(entry.at) } })}
              </Typography>
            </li>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
