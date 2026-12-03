import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { formatMoney } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import type { Translate } from '@/i18n/fallback';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { BrandReturn } from '@/hooks/useBrandReturns';
import { returnStatus } from './return-labels';

/** "Collar × 2" for one line, "Collar × 2 +1" when there are more. */
export function returnItemsSummary(t: Translate, row: Pick<BrandReturn, 'items'>): string {
  const [first] = row.items;
  if (!first) return '—';
  const line = t('partners.returns.itemLine', { vars: { name: first.name, qty: first.qty } });
  return row.items.length > 1
    ? t('partners.returns.itemsMore', { vars: { first: line, more: row.items.length - 1 } })
    : line;
}

/** A return's status chip in the Partner app's words. */
export function ReturnStatusChip({
  status,
  testID,
}: Readonly<{ status: string; testID?: string }>) {
  const { t } = useTranslation();
  const label = returnStatus(status);
  return <ToneChip label={t(label.key)} tone={label.tone} testID={testID} />;
}

/** One return on Product Returns: number, status, buyer, items, value and date. Pressing opens it. */
export function ReturnRow({ row, onOpen }: Readonly<{ row: BrandReturn; onOpen: () => void }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { muted } = useThemeColors();
  const title = t('partners.returns.detailTitle', { vars: { no: row.return_no } });
  return (
    <XStack
      testID={`brand-return-${row.id}`}
      role="button"
      aria-label={title}
      tabIndex={0}
      onPress={onOpen}
      pressStyle={PRESS_STYLE.row}
      alignItems="center"
      gap={10}
      paddingHorizontal={16}
      paddingVertical={12}
      minHeight={48}
    >
      <YStack flex={1} minWidth={0} gap={4}>
        <XStack alignItems="center" gap={8} flexWrap="wrap">
          <Text fontSize={15} fontWeight="700" color="$color">
            {title}
          </Text>
          <ReturnStatusChip status={row.status} testID={`brand-return-status-${row.id}`} />
        </XStack>
        <Text fontSize={13} color="$muted" numberOfLines={1}>
          {row.buyer_name} · {returnItemsSummary(t, row)}
        </Text>
        <Text fontSize={12} color="$muted">
          {t('partners.returns.colOrder')}: {row.order_no} · {formatDate(row.created_at) || '—'}
        </Text>
      </YStack>
      <Text fontSize={14} fontWeight="700" color="$color">
        {formatMoney(row.gross, { decimals: 2 })}
      </Text>
      <MaterialIcons name="chevron-right" size={20} color={muted} />
    </XStack>
  );
}
