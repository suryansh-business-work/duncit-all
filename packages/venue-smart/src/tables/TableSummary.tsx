import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { DuncitButton } from '@duncit/buttons';
import { venueTableCameraSaysOccupied, venueTableStatusKey, venueTableTimeInStatus } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { dotStatusSx, softButtonSx } from '../common/phone';
import { useMinuteNow } from '../common/useMinuteNow';
import { PHONE_STATUS_TONE, STATUS_TONE } from './statusTone';
import type { TableDetail } from './tables.documents';

interface Props {
  table: TableDetail;
  /** Table monitoring is on, so a camera-set status says so. */
  monitoringOn: boolean;
  onEdit: () => void;
}

/** The table's name and status, its seats and place, how long it has been so, and Edit. */
export default function TableSummary({ table, monitoringOn, onEdit }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const now = useMinuteNow();
  const since = venueTableTimeInStatus(table.status_changed_at, now);
  const place = [t('venueSmartFloor.tables.seats', { vars: { count: table.seats } }), table.area, table.floor].filter(Boolean).join(' · ');
  const camera = venueTableCameraSaysOccupied(table, monitoringOn);
  const timing = [t(since.key, { vars: since.vars }), camera ? t('venueSmartFloor.tables.cameraSays') : ''].filter(Boolean).join(' · ');
  return (
    <Card variant="outlined" data-testid="table-summary">
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h5" component="h2">
              {table.label}
            </Typography>
            <Chip
              size="small"
              color={STATUS_TONE[table.status]}
              label={t(venueTableStatusKey(table.status))}
              sx={dotStatusSx(PHONE_STATUS_TONE[table.status])}
              data-testid="table-summary-status"
            />
          </Stack>
          <div>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {place}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="table-timing">
              {timing}
            </Typography>
          </div>
          <DuncitButton
            startIcon={<EditOutlinedIcon />}
            onClick={onEdit}
            sx={[{ alignSelf: { xs: 'stretch', sm: 'flex-start' } }, softButtonSx]}
            data-testid="table-edit"
          >
            {t('venueSmartFloor.detail.edit')}
          </DuncitButton>
        </Stack>
      </CardContent>
    </Card>
  );
}
