import { Text, XStack, YStack } from 'tamagui';

import {
  FoodTaxMode,
  VenuePosOrderStatus,
  type VsPosBillFragment,
} from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { lineDetail } from './lineDetail';
import { money } from './money';
import { MoneyRow } from './PosBits';

type Bill = VsPosBillFragment;

/** What was rung up, line by line; a line sent to the kitchen says so. */
export function BillLines({ bill, symbol }: Readonly<{ bill: Bill; symbol?: string }>) {
  const { t } = useTranslation();
  const lines = bill.lines.filter((line) => !line.voided);
  if (lines.length === 0) {
    return (
      <Text testID="pos-bill-no-items" fontSize={15} color="$muted">
        {t('venueSmartPos.bill.noItems')}
      </Text>
    );
  }
  return (
    <YStack gap={10} testID="pos-bill-lines">
      {lines.map((line) => {
        const detail = lineDetail({
          size: line.size,
          modifiers: line.modifiers.map((pick) => pick.name),
          note: line.note,
        });
        return (
          <XStack
            key={line.id}
            gap={10}
            alignItems="flex-start"
            testID={`pos-bill-line-${line.id}`}
          >
            <YStack flex={1} gap={2}>
              <Text fontSize={15} fontWeight="600" color="$color">
                {t('venueSmartPos.bill.line', { vars: { qty: line.qty, name: line.name } })}
              </Text>
              {detail ? (
                <Text fontSize={13} color="$muted">
                  {detail}
                </Text>
              ) : null}
              {line.sent ? (
                <Text fontSize={12} fontWeight="700" color="$success">
                  {t('venueSmartPos.bill.sent')}
                </Text>
              ) : null}
            </YStack>
            <Text fontSize={15} fontWeight="600" color="$color">
              {money(line.line_paise, symbol)}
            </Text>
          </XStack>
        );
      })}
    </YStack>
  );
}

/** The bill's money: items, discount, tax, total, then what is paid, refunded and still due. */
export function BillTotals({ bill, symbol }: Readonly<{ bill: Bill; symbol?: string }>) {
  const { t } = useTranslation();
  const live = bill.status === VenuePosOrderStatus.Open || bill.status === VenuePosOrderStatus.Held;
  const taxKey =
    bill.tax_mode === FoodTaxMode.Inclusive
      ? 'venueSmartPos.bill.taxIncluded'
      : 'venueSmartPos.bill.tax';
  return (
    <YStack gap={6} testID="pos-bill-totals">
      <MoneyRow
        label={t('venueSmartPos.bill.subtotal')}
        value={money(bill.subtotal_paise, symbol)}
      />
      {bill.discount_paise > 0 ? (
        <MoneyRow
          testID="pos-bill-discount"
          label={t('venueSmartPos.bill.discount')}
          value={`−${money(bill.discount_paise, symbol)}`}
          tone="good"
        />
      ) : null}
      {bill.tax_paise > 0 ? (
        <MoneyRow testID="pos-bill-tax" label={t(taxKey)} value={money(bill.tax_paise, symbol)} />
      ) : null}
      <MoneyRow
        testID="pos-bill-total"
        label={t('venueSmartPos.bill.total')}
        value={money(bill.total_paise, symbol)}
        strong
      />
      {bill.paid_paise > 0 ? (
        <MoneyRow
          testID="pos-bill-paid"
          label={t('venueSmartPos.bill.paid')}
          value={money(bill.paid_paise, symbol)}
        />
      ) : null}
      {bill.refunded_paise > 0 ? (
        <MoneyRow
          testID="pos-bill-refunded"
          label={t('venueSmartPos.bill.refunded')}
          value={money(bill.refunded_paise, symbol)}
          tone="bad"
        />
      ) : null}
      {live && bill.paid_paise > 0 ? (
        <MoneyRow
          testID="pos-bill-due"
          label={t('venueSmartPos.bill.due')}
          value={money(bill.due_paise, symbol)}
          strong
        />
      ) : null}
    </YStack>
  );
}
