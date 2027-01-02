import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import QrCodeIcon from '@mui/icons-material/QrCode2';
import { DuncitButton } from '@duncit/buttons';
import { venueTableStatusCounts, venueTableStatusKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import LoadState from '../common/LoadState';
import { STATUS_TONE } from '../tables/statusTone';
import type { FloorTable } from '../tables/tables.documents';
import type { LiveRead } from './useLiveDeskData';

interface Props {
  read: LiveRead<{ tables: FloorTable[] }>;
  /** Table QR is on: the card leads to the page where each table's QR is printed. */
  withQr: boolean;
}

function Legend({ tables }: Readonly<{ tables: readonly FloorTable[] }>) {
  const { t } = useFloorCopy();
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'center' }} data-testid="occupancy-legend">
      {venueTableStatusCounts(tables).map(({ status, count }) => (
        <Stack key={status} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Box aria-hidden sx={{ width: 14, height: 14, borderRadius: 0.5, border: 2, borderColor: `${STATUS_TONE[status]}.main` }} />
          <Typography variant="body2" data-testid={`occupancy-count-${status}`}>
            {t('venueSmartWebFloor.liveDesk.occupancy.legend', { vars: { status: t(venueTableStatusKey(status)), count } })}
          </Typography>
        </Stack>
      ))}
      <Typography variant="body2" sx={{ fontWeight: 700, ml: 'auto' }} data-testid="occupancy-total">
        {t('venueSmartWebFloor.liveDesk.occupancy.total', { vars: { count: tables.length } })}
      </Typography>
    </Stack>
  );
}

/** Every table of the venue as a box topped by its status colour, with how many are in each status. */
export default function TableOccupancy({ read, withQr }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { onNavigate } = useSmartHost();
  const tables = read.data?.tables;
  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid="occupancy">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" component="h2">
              {t('venueSmartWebFloor.liveDesk.occupancy.title')}
            </Typography>
            {withQr ? (
              <DuncitButton size="small" variant="outlined" startIcon={<QrCodeIcon />} onClick={() => onNavigate({ to: 'tables' })} data-testid="occupancy-qr">
                {t('venueSmartWebFloor.liveDesk.occupancy.qr')}
              </DuncitButton>
            ) : null}
          </Stack>
          <LoadState loading={!tables} error={tables ? null : read.error} failedKey="venueSmartFloor.tables.loadFailed" onRetry={read.retry} testId="occupancy">
            {tables && tables.length > 0 ? (
              <>
                <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))' }} role="list" data-testid="occupancy-grid">
                  {tables.map((table) => (
                    <Box
                      key={table.id}
                      role="listitem"
                      title={t(venueTableStatusKey(table.status))}
                      sx={{ py: 1.5, textAlign: 'center', borderRadius: 2, bgcolor: 'action.hover', borderTop: 4, borderColor: `${STATUS_TONE[table.status]}.main`, typography: 'body2', fontWeight: 700 }}
                      data-testid={`occupancy-table-${table.id}`}
                    >
                      {table.label}
                    </Box>
                  ))}
                </Box>
                <Legend tables={tables} />
              </>
            ) : (
              <Typography sx={{ color: 'text.secondary' }} data-testid="occupancy-empty">
                {t('venueSmartWebFloor.liveDesk.occupancy.empty')}
              </Typography>
            )}
          </LoadState>
        </Stack>
      </CardContent>
    </Card>
  );
}
