import { Alert, Badge, Box, CircularProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { kitchenBoardColumns, kitchenColumnLabel } from '@duncit/utils';
import KitchenBoardHeader from './KitchenBoardHeader';
import KitchenOrderCard from './KitchenOrderCard';
import { useKitchenBoard } from './useKitchenBoard';
import { useWakeLock } from './useScreenControls';

interface Props {
  session: string;
  /** The owner ended this sign-in (new password, login removed) or it expired. */
  onSessionEnded: () => void;
  onSignOut: () => void;
}

/**
 * The signed-in screen: every paid order still with the kitchen in four
 * columns — new, accepted, cooking, ready — each oldest first, with the step
 * the server says this screen may take on each card. Keeps the TV awake while it is open.
 */
export default function KitchenBoard({ session, onSessionEnded, onSignOut }: Readonly<Props>) {
  const { t } = useTranslation();
  const live = useKitchenBoard(session, onSessionEnded);
  useWakeLock();

  if (live.loading) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
        <CircularProgress size={64} aria-label={t('venueFoodOwner.common.loading')} />
      </Box>
    );
  }
  if (!live.board) {
    return (
      <Alert
        severity="error"
        sx={{ typography: 'h6' }}
        action={
          <DuncitButton color="inherit" size="large" onClick={live.retry}>
            {t('venueFoodOwner.common.retry')}
          </DuncitButton>
        }
        data-testid="kitchen-board-error"
      >
        {live.failure}
      </Alert>
    );
  }

  const columns = kitchenBoardColumns(live.board.orders);
  const movesTo = live.board.moves_to;
  return (
    <Stack spacing={3} data-testid="kitchen-board">
      <KitchenBoardHeader board={live.board} offline={live.offline} onSignOut={onSignOut} />
      <Box role="status" aria-live="polite" sx={visuallyHidden}>
        {live.announcement}
      </Box>
      {live.board.orders.length === 0 ? (
        <Typography variant="h4" component="p" color="text.secondary" sx={{ textAlign: 'center', py: 8 }} data-testid="kitchen-empty">
          {t('venueFoodOwner.board.noOrders')}
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
          {columns.map((column) => (
            <Stack component="section" key={column.status} spacing={2} aria-labelledby={`kitchen-column-${column.status}`}>
              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Typography id={`kitchen-column-${column.status}`} variant="h4" component="h2" sx={{ fontWeight: 'fontWeightBold' }}>
                  {kitchenColumnLabel(t, column.status)}
                </Typography>
                <Badge badgeContent={column.orders.length} color="primary" showZero sx={{ '& .MuiBadge-badge': { typography: 'h6' } }} />
              </Stack>
              {column.orders.length === 0 ? (
                <Typography variant="h6" color="text.secondary">
                  {t('venueFoodOwner.board.emptyColumn')}
                </Typography>
              ) : (
                column.orders.map((order) => (
                  <KitchenOrderCard
                    key={order.id}
                    order={order}
                    movesTo={movesTo}
                    nowMs={live.nowMs}
                    busy={live.movingId === order.id}
                    onMove={live.move}
                  />
                ))
              )}
            </Stack>
          ))}
        </Box>
      )}
    </Stack>
  );
}

/**
 * Read by screen readers, never drawn: the new-order announcements. Units are
 * spelled out because `sx` reads a bare 1 as 100%.
 */
const visuallyHidden = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  border: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
} as const;
