import { Text } from 'tamagui';
import { brandReturnItemsSummary, brandReturnStatus, formatMoney } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { DeskRow } from '@/components/brand-studio/DeskRow';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandReturn } from '@/hooks/useBrandReturns';

/** A return's status chip in the Partner app's words. */
export function ReturnStatusChip({
  status,
  testID,
}: Readonly<{ status: string; testID?: string }>) {
  const { t } = useTranslation();
  const label = brandReturnStatus(status);
  return <ToneChip label={t(label.key)} tone={label.tone} testID={testID} />;
}

/** One return on Product Returns: number, status, buyer, items, value and date. Pressing opens it. */
export function ReturnRow({ row, onOpen }: Readonly<{ row: BrandReturn; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const title = t('partners.returns.detailTitle', { vars: { no: row.return_no } });
  return (
    <DeskRow
      testID={`brand-return-${row.id}`}
      label={title}
      onOpen={onOpen}
      title={title}
      trailing={
        <Text fontSize={14} fontWeight="700" color="$color">
          {formatMoney(row.gross, { decimals: 2 })}
        </Text>
      }
      footer={{
        chip: <ReturnStatusChip status={row.status} testID={`brand-return-status-${row.id}`} />,
        meta: (
          <Text fontSize={12} color="$muted">
            {t('partners.returns.colOrder')}: {row.order_no} · {formatDate(row.created_at) || '—'}
          </Text>
        ),
      }}
    >
      <Text fontSize={13} color="$muted" numberOfLines={1}>
        {row.buyer_name} · {brandReturnItemsSummary(t, row.items)}
      </Text>
    </DeskRow>
  );
}
