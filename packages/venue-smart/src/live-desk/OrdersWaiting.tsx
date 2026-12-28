import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { LIVE_DESK_ORDERS_SHOWN, liveDeskWaitedMinutes, liveDeskWaitingOrders } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import LoadState from '../common/LoadState';
import type { OrdersBoard } from '../kitchen/board.documents';
import type { LiveRead } from './useLiveDeskData';

function Waiting({ board }: Readonly<{ board: OrdersBoard }>) {
  const { t } = useFloorCopy();
  const waiting = liveDeskWaitingOrders(board.cards);
  if (waiting.length === 0) {
    return (
      <Typography sx={{ color: 'text.secondary' }} data-testid="orders-empty">
        {t('venueSmartWebFloor.liveDesk.orders.empty')}
      </Typography>
    );
  }
  return (
    <Stack spacing={1} role="list" data-testid="orders-list">
      {waiting.slice(0, LIVE_DESK_ORDERS_SHOWN).map((card) => (
        <Stack key={card.id} direction="row" role="listitem" sx={{ alignItems: 'center', gap: 2, py: 0.75, borderBottom: 1, borderColor: 'divider' }} data-testid={`order-${card.id}`}>
          <Typography sx={{ fontWeight: 700, flex: 1 }}>{card.title}</Typography>
          <Typography variant="body2" sx={{ flex: 1 }}>
            {card.table_label ? t('venueSmartWebFloor.liveDesk.orders.table', { vars: { label: card.table_label } }) : t('venueSmartWebFloor.liveDesk.orders.counter')}
          </Typography>
          <Chip size="small" color="error" variant="outlined" label={t('venueSmartWebFloor.liveDesk.orders.age', { vars: { count: liveDeskWaitedMinutes(card.age_seconds) } })} />
        </Stack>
      ))}
    </Stack>
  );
}

/** The kitchen's orders still to be made, oldest first with how long each has waited, and how many wait in all. */
export default function OrdersWaiting({ read }: Readonly<{ read: LiveRead<OrdersBoard> }>) {
  const { t } = useFloorCopy();
  const board = read.data;
  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid="live-orders">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" component="h2">
              {t('venueSmartWebFloor.liveDesk.orders.title')}
            </Typography>
            {board ? (
              <Box component="span" sx={{ color: 'error.main', typography: 'h5', fontWeight: 800 }} data-testid="orders-count">
                {board.counts.active}
              </Box>
            ) : null}
          </Stack>
          <LoadState loading={!board} error={board ? null : read.error} failedKey="venueSmartCameras.common.loadFailed" onRetry={read.retry} testId="live-orders">
            {board ? <Waiting board={board} /> : null}
          </LoadState>
        </Stack>
      </CardContent>
    </Card>
  );
}
