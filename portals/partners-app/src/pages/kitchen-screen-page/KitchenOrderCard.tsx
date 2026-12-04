import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CircleIcon from '@mui/icons-material/Circle';
import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import {
  foodDietLabel,
  foodOrderAdvanceLabel,
  isVegFood,
  kitchenMoney,
  kitchenNextStep,
  kitchenTableLabel,
  kitchenUrgency,
  kitchenWaitLabel,
  kitchenWaitMinutes,
  type KitchenUrgency,
  type VenueFoodOrderStatus,
  type VenueKitchenOrder,
} from '@duncit/utils';

/** The palette each wait is painted with — green, then amber, then red as the order waits. */
const URGENCY_COLOR: Readonly<Record<KitchenUrgency, 'success' | 'warning' | 'error'>> = {
  fresh: 'success',
  late: 'warning',
  urgent: 'error',
};

interface Props {
  order: VenueKitchenOrder;
  /** The steps this screen may take an order to — the board's moves_to, decided by the server. */
  movesTo: readonly VenueFoodOrderStatus[];
  /** The server's time now, so the wait reads right on a TV whose clock is out. */
  nowMs: number;
  busy: boolean;
  onMove: (order: VenueKitchenOrder, next: VenueFoodOrderStatus) => void;
}

/**
 * One order as the kitchen reads it from across the room: the table and the
 * wait first and largest, then each dish with its quantity, then the guest's
 * note. Money and the phone number show only when the role was sent them.
 */
export default function KitchenOrderCard({ order, movesTo, nowMs, busy, onMove }: Readonly<Props>) {
  const { t } = useTranslation();
  const minutes = kitchenWaitMinutes(order, nowMs);
  const color = URGENCY_COLOR[kitchenUrgency(minutes)];
  const next = kitchenNextStep(movesTo, order);
  const total = kitchenMoney(order.total, order.currency_symbol);

  return (
    <Card
      component="article"
      aria-label={t('venueFoodOwner.board.orderNo', { vars: { no: order.order_no } })}
      data-testid={`kitchen-order-${order.id}`}
      sx={{
        borderLeftStyle: 'solid',
        borderLeftWidth: (theme) => theme.spacing(1),
        borderLeftColor: `${color}.main`,
      }}
    >
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h4" component="h3" sx={{ fontWeight: 'fontWeightBold' }}>
              {kitchenTableLabel(t, order)}
            </Typography>
            <Chip
              icon={<AccessTimeIcon />}
              label={kitchenWaitLabel(t, minutes)}
              color={color}
              sx={{ typography: 'h6', height: 'auto', py: 0.5 }}
              data-testid={`kitchen-order-${order.id}-wait`}
            />
          </Stack>
          <Typography variant="h6" color="text.secondary">
            {t('venueFoodOwner.board.orderNo', { vars: { no: order.order_no } })} ·{' '}
            {t('venueFoodOwner.board.customer', { vars: { name: order.customer_name } })}
          </Typography>
          {order.customer_phone ? (
            <Typography variant="h6">{t('venueFoodOwner.board.phone', { vars: { phone: order.customer_phone } })}</Typography>
          ) : null}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {order.items.map((line, index) => (
              <Stack component="li" key={`${line.name}-${index}`} direction="row" spacing={1} sx={{ alignItems: 'center', py: 0.5 }}>
                <CircleIcon
                  fontSize="small"
                  color={isVegFood(line.diet) ? 'success' : 'error'}
                  titleAccess={foodDietLabel(t, line.diet)}
                />
                <Typography variant="h5" component="span" sx={{ fontWeight: 'fontWeightMedium' }}>
                  {t('venueFoodOwner.orders.itemLine', { vars: { qty: line.quantity, name: line.name } })}
                </Typography>
              </Stack>
            ))}
          </Box>
          {order.note ? (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', p: 1.5, borderRadius: 1, bgcolor: 'warning.light', color: 'warning.contrastText' }}>
              <StickyNote2OutlinedIcon aria-hidden />
              <Typography variant="h6" component="p">
                <strong>{t('venueFoodOwner.board.note')}:</strong> {order.note}
              </Typography>
            </Stack>
          ) : null}
          {total ? (
            <Typography variant="h6" sx={{ fontWeight: 'fontWeightBold' }}>
              {t('venueFoodOwner.board.total', { vars: { amount: total } })}
            </Typography>
          ) : null}
          {next ? (
            <DuncitButton
              variant="contained"
              size="large"
              fullWidth
              loading={busy}
              onClick={() => onMove(order, next)}
              sx={{ typography: 'h6', py: 1.5 }}
              data-testid={`kitchen-order-${order.id}-advance`}
            >
              {foodOrderAdvanceLabel(t, next)}
            </DuncitButton>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
