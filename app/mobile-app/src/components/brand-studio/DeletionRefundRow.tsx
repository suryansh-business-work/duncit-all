import { Text } from 'tamagui';
import { brandOrderItemsSummary, deletionRefundFacts, orderRefundStatus } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { Fact } from '@/components/brand-returns/ReturnDetailSections';
import type { DeletionRefundRow as Row } from '@/hooks/useBrandDeletionRefunds';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { DeskRow } from './DeskRow';

/**
 * One cancelled order: who is refunded, what goes back and where it stands —
 * the Partner table's columns as one card. Pressing it opens the order.
 */
export function DeletionRefundRow({ row, onOpen }: Readonly<{ row: Row; onOpen: () => void }>) {
  const { t } = useTranslation();
  const formats = useDateFormat();
  const refund = orderRefundStatus(row.refund.status);
  return (
    <DeskRow
      testID={`deletion-refund-${row.id}`}
      label={row.order_no}
      onOpen={onOpen}
      title={row.order_no}
      chip={
        <ToneChip
          label={t(refund.key)}
          tone={refund.tone}
          testID={`deletion-refund-status-${row.id}`}
        />
      }
    >
      <Text fontSize={13} color="$muted" numberOfLines={1}>
        {row.buyer_name} · {brandOrderItemsSummary(t, row.line_items)}
      </Text>
      {deletionRefundFacts(t, row, formats).map((fact) => (
        <Fact key={fact.label} label={fact.label} value={fact.value} />
      ))}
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
    </DeskRow>
  );
}
