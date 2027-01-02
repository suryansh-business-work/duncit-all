import { Card, CardActionArea, CardContent, Chip, Stack, Typography } from '@mui/material';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import EventSeatIcon from '@mui/icons-material/EventSeat';
import { venueTableCameraSaysOccupied, venueTableStatusKey, venueTableTimeInStatus } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { dotStatusSx, onPhone, useIsPhone } from '../common/phone';
import { PHONE_STATUS_TONE, STATUS_TONE } from './statusTone';
import type { FloorTable } from './tables.documents';

interface Props {
  table: FloorTable;
  /** The time now, in ms: how long the table has been in its status is counted to it. */
  now: number;
  /** Table monitoring is on, so a camera-set status says so. */
  monitoringOn: boolean;
}

/** One table on the floor plan: its name, seats, status and for how long, and a link to its page. */
export default function TableCard({ table, now, monitoringOn }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { onNavigate } = useSmartHost();
  const status = t(venueTableStatusKey(table.status));
  const since = venueTableTimeInStatus(table.status_changed_at, now);
  const time = t(since.key, { vars: since.vars });
  const isPhone = useIsPhone();
  const seats = t('venueSmartFloor.tables.seats', { vars: { count: table.seats } });
  const tone = PHONE_STATUS_TONE[table.status];
  return (
    <Card variant="outlined" data-testid={`table-card-${table.id}`} sx={onPhone({ borderTop: 6, borderTopColor: `${tone}.main` })}>
      <CardActionArea
        onClick={() => onNavigate({ to: 'table', id: table.id })}
        aria-label={t('venueSmartFloor.tables.open', { vars: { name: table.label, status, time } })}
      >
        <CardContent>
          <Stack spacing={1}>
            <Typography variant="h6" component="p">
              {table.label}
            </Typography>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }} data-testid={`table-seats-${table.id}`}>
              {isPhone ? <EventSeatIcon fontSize="small" aria-hidden /> : null}
              <Typography variant="body2" noWrap={isPhone}>
                {isPhone && table.area ? `${seats} · ${table.area}` : seats}
              </Typography>
            </Stack>
            <Chip size="small" color={STATUS_TONE[table.status]} label={status} sx={[{ alignSelf: 'flex-start' }, dotStatusSx(tone)]} />
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`table-time-${table.id}`}>
              {time}
            </Typography>
            {venueTableCameraSaysOccupied(table, monitoringOn) ? (
              <Stack direction="row" spacing={0.5} sx={[{ alignItems: 'center', color: 'text.secondary' }, onPhone({ color: 'primary.main' })]} data-testid={`table-camera-${table.id}`}>
                <VideocamOutlinedIcon fontSize="small" aria-hidden />
                <Typography variant="caption">{t('venueSmartFloor.tables.cameraSays')}</Typography>
              </Stack>
            ) : null}
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
