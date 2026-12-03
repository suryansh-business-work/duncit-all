import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { formatMoney, type FulfilmentTone } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { Fact } from '@/components/brand-returns/ReturnDetailSections';
import type { DeletionRefundRow as Row } from '@/hooks/useBrandDeletionRefunds';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const DASH = '—';

/** The Partner app's refund words and chip tones (`partners.orders.refund*`). */
const REFUND: Readonly<Record<string, { key: string; tone: FulfilmentTone }>> = {
  PENDING: { key: 'partners.orders.refundPending', tone: 'pending' },
  PROCESSED: { key: 'partners.orders.refundProcessed', tone: 'done' },
  RECORDED: { key: 'partners.orders.refundRecorded', tone: 'moving' },
  FAILED: { key: 'partners.orders.refundFailed', tone: 'failed' },
};
const NO_REFUND = { key: 'partners.orders.refundNone', tone: 'neutral' as const };

/**
 * One cancelled order: who is refunded, what goes back and where it stands —
 * the Partner table's columns as one card. Pressing it opens the order.
 */
export function DeletionRefundRow({ row, onOpen }: Readonly<{ row: Row; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useDateFormat();
  const { muted } = useThemeColors();
  const refund = REFUND[row.refund.status] ?? NO_REFUND;
  const money = (amount: number) =>
    formatMoney(amount, { decimals: 2, symbol: row.currency_symbol || undefined });
  const [first] = row.line_items;
  let items = DASH;
  if (first) {
    const line = t('partners.orders.itemLine', { vars: { name: first.name, qty: first.qty } });
    items =
      row.line_items.length > 1
        ? t('partners.orders.itemsMore', { vars: { first: line, more: row.line_items.length - 1 } })
        : line;
  }
  return (
    <XStack
      testID={`deletion-refund-${row.id}`}
      role="button"
      aria-label={row.order_no}
      tabIndex={0}
      onPress={onOpen}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={10}
      paddingHorizontal={16}
      paddingVertical={12}
    >
      <YStack flex={1} minWidth={0} gap={4}>
        <XStack alignItems="center" gap={8} flexWrap="wrap">
          <Text fontSize={15} fontWeight="700" color="$color">
            {row.order_no}
          </Text>
          <ToneChip
            label={t(refund.key)}
            tone={refund.tone}
            testID={`deletion-refund-status-${row.id}`}
          />
        </XStack>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {row.buyer_name} · {items}
        </Text>
        <Fact
          label={t('partners.deletionRefunds.colRequest')}
          value={row.deletion_request_no || DASH}
        />
        <Fact label={t('partners.deletionRefunds.colBrand')} value={row.brand_name || DASH} />
        <Fact label={t('partners.deletionRefunds.colOrderTotal')} value={money(row.total)} />
        <Fact
          label={t('partners.deletionRefunds.colRefundAmount')}
          value={money(row.refund.amount)}
        />
        <Fact label={t('partners.deletionRefunds.colRefundCoins')} value={row.refund.coins} />
        <Fact
          label={t('partners.deletionRefunds.colCancelledOn')}
          value={row.cancelled_at ? formatDate(row.cancelled_at) : DASH}
        />
        <Fact
          label={t('partners.deletionRefunds.colRefundedOn')}
          value={row.refund.refunded_at ? formatDateTime(row.refund.refunded_at) : DASH}
        />
        {row.refund.razorpay_refund_id ? (
          <Fact
            label={t('partners.deletionRefunds.colRefundRef')}
            value={row.refund.razorpay_refund_id}
          />
        ) : null}
        {row.refund.error ? (
          <Text
            role="alert"
            fontSize={13}
            color="$danger"
            testID={`deletion-refund-error-${row.id}`}
          >
            {t('partners.deletionRefunds.colProblem')}: {row.refund.error}
          </Text>
        ) : null}
      </YStack>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
