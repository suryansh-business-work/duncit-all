import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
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
    <Card variant="outlined" data-testid="table-history">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartFloor.history.heading')}
          </Typography>
          {history.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="table-history-empty">
              {t('venueSmartFloor.history.empty')}
            </Typography>
          ) : (
            <Stack component="ol" spacing={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {history.map((entry, index) => (
                <Box component="li" key={`${entry.at}-${index}`} data-testid={`table-history-${index}`} sx={{ display: 'flex', gap: 1.5 }}>
                  <Box
                    aria-hidden
                    data-testid={`table-history-dot-${index}`}
                    sx={{ width: 10, height: 10, mt: 0.5, borderRadius: '50%', bgcolor: 'primary.main', flexShrink: 0 }}
                  />
                  <div>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {text(entry)}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {t('venueSmartFloor.history.by', { vars: { who: entry.actor_label, when: formatDateTime(entry.at) } })}
                    </Typography>
                  </div>
                </Box>
              ))}
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
