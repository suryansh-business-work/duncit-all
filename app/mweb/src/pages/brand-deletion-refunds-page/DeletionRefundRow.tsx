import { Alert, ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { formatMoney, type FulfilmentTone } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import Fact from '../brand-studio-shared/Fact';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { DeletionRefundRow as Row } from './queries';

const DASH = '—';

const REFUND: Readonly<Record<string, { key: string; tone: FulfilmentTone }>> = {
  PENDING: { key: 'partners.orders.refundPending', tone: 'pending' },
  PROCESSED: { key: 'partners.orders.refundProcessed', tone: 'done' },
  RECORDED: { key: 'partners.orders.refundRecorded', tone: 'moving' },
  FAILED: { key: 'partners.orders.refundFailed', tone: 'failed' },
};
const NO_REFUND = { key: 'partners.orders.refundNone', tone: 'neutral' as const };

/** One cancelled order and its refund. Native twin: brand-studio/DeletionRefundRow. */
export default function DeletionRefundRow({ row, onOpen }: Readonly<{ row: Row; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useDateFormat();
  const refund = REFUND[row.refund.status] ?? NO_REFUND;
  const money = (amount: number) => formatMoney(amount, { decimals: 2, symbol: row.currency_symbol || undefined });
  const [first] = row.line_items;
  let items = DASH;
  if (first) {
    const line = t('partners.orders.itemLine', { vars: { name: first.name, qty: first.qty } });
    items = row.line_items.length > 1 ? t('partners.orders.itemsMore', { vars: { first: line, more: row.line_items.length - 1 } }) : line;
  }
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={row.order_no}
      data-testid={`deletion-refund-${row.id}`}
      sx={{ width: '100%', gap: 1.25, px: 2, py: 1.5, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{row.order_no}</Typography>
          <ToneChip label={t(refund.key)} tone={refund.tone} testId={`deletion-refund-status-${row.id}`} />
        </Stack>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>{row.buyer_name} · {items}</Typography>
        <Fact label={t('partners.deletionRefunds.colRequest')} value={row.deletion_request_no || DASH} />
        <Fact label={t('partners.deletionRefunds.colBrand')} value={row.brand_name || DASH} />
        <Fact label={t('partners.deletionRefunds.colOrderTotal')} value={money(row.total)} />
        <Fact label={t('partners.deletionRefunds.colRefundAmount')} value={money(row.refund.amount)} />
        <Fact label={t('partners.deletionRefunds.colRefundCoins')} value={row.refund.coins} />
        <Fact label={t('partners.deletionRefunds.colCancelledOn')} value={row.cancelled_at ? formatDate(row.cancelled_at) : DASH} />
        <Fact label={t('partners.deletionRefunds.colRefundedOn')} value={row.refund.refunded_at ? formatDateTime(row.refund.refunded_at) : DASH} />
        {row.refund.razorpay_refund_id && <Fact label={t('partners.deletionRefunds.colRefundRef')} value={row.refund.razorpay_refund_id} />}
        {row.refund.error && (
          <Alert severity="error" data-testid={`deletion-refund-error-${row.id}`}>
            {t('partners.deletionRefunds.colProblem')}: {row.refund.error}
          </Alert>
        )}
      </Stack>
      <ChevronRightRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
