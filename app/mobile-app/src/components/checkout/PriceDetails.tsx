import { YStack } from 'tamagui';
import { priceDetailLines, type ExclusiveOfGstBill } from '@duncit/utils';

import { SummaryRow as Row } from '@/components/checkout/SummaryRow';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutBreakup } from '@/utils/checkout-math';

import type { CheckoutDiscount } from './OrderSummary';
import { SheetRow } from './SheetRow';

interface Props {
  ticket: { label: string; value: string };
  /** The bill read like a GST invoice: subtotal and discounts before tax. */
  bill: ExclusiveOfGstBill<CheckoutDiscount>;
  breakup: CheckoutBreakup;
  roundOff: number;
  total: string;
  fmt: (value: number) => string;
}

/** The invoice lines behind the total, in a sheet. Nothing to open when the
 * ticket line already is the whole story. mWeb twin: checkout-page/PriceDetails. */
export function PriceDetails({ ticket, bill, breakup, roundOff, total, fmt }: Readonly<Props>) {
  const { t } = useTranslation();
  const lines = priceDetailLines(bill.discounts, breakup.gstPct, roundOff, t);
  if (!lines) return null;
  const { taxed, subtotalLabel, gstLabel, roundOffLabel, inside } = lines;

  return (
    <SheetRow
      id="price"
      icon="receipt-long"
      title={t('mweb.orderDetail.priceDetails')}
      subtitle={inside}
    >
      <YStack gap={8} testID="price-details">
        <Row label={ticket.label} value={ticket.value} />
        {taxed ? <Row label={subtotalLabel} value={fmt(bill.subtotal)} /> : null}
        {bill.discounts.map((discount) => (
          <Row
            key={discount.key}
            testID={discount.testID}
            label={discount.label}
            value={`− ${fmt(discount.amount)}`}
            tone="$success"
          />
        ))}
        {taxed && bill.discounts.length > 0 ? (
          <Row label={t('mweb.checkout.taxableValue')} value={fmt(breakup.subtotal)} />
        ) : null}
        {taxed ? (
          <Row testID="order-summary-gst" label={gstLabel} value={fmt(breakup.gst)} />
        ) : null}
        {roundOff > 0 ? (
          <Row
            testID="order-summary-round-off"
            label={roundOffLabel}
            value={`+ ${fmt(roundOff)}`}
          />
        ) : null}
        <YStack height={1} backgroundColor="$borderColor" />
        <Row
          testID="price-details-total"
          label={t('mweb.checkout.totalPayable')}
          value={total}
          bold
        />
      </YStack>
    </SheetRow>
  );
}
