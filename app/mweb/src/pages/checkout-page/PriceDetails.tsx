import { Divider, Stack } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { priceDetailLines, type ExclusiveOfGstBill } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutDiscount } from './OrderSummaryCard';
import SheetRow from './SheetRow';
import Row from './SummaryRow';

interface Props {
  ticket: { label: string; value: string };
  /** The bill read like a GST invoice: subtotal and discounts before tax. */
  bill: ExclusiveOfGstBill<CheckoutDiscount>;
  breakup: { subtotal: number; gst: number; gstPct: number };
  roundOff: number;
  total: string;
  fmt: (value: number) => string;
}

/** The invoice lines behind the total, in a sheet. Nothing to open when the
 * ticket line already is the whole story. */
export default function PriceDetails({ ticket, bill, breakup, roundOff, total, fmt }: Readonly<Props>) {
  const { t } = useTranslation();
  const lines = priceDetailLines(bill.discounts, breakup.gstPct, roundOff, t);
  if (!lines) return null;
  const { taxed, subtotalLabel, gstLabel, roundOffLabel, inside } = lines;

  return (
    <SheetRow id="price" icon={<ReceiptLongIcon />} title={t('mweb.orderDetail.priceDetails')} subtitle={inside}>
      <Stack spacing={1} data-testid="price-details">
        <Row label={ticket.label} value={ticket.value} />
        {taxed && <Row label={subtotalLabel} value={fmt(bill.subtotal)} />}
        {bill.discounts.map((discount) => (
          <Row key={discount.key} testId={discount.testId} label={discount.label} value={`− ${fmt(discount.amount)}`} tone="success.main" />
        ))}
        {taxed && bill.discounts.length > 0 && <Row label={t('mweb.checkout.taxableValue')} value={fmt(breakup.subtotal)} />}
        {taxed && <Row testId="order-summary-gst" label={gstLabel} value={fmt(breakup.gst)} />}
        {roundOff > 0 && <Row testId="order-summary-round-off" label={roundOffLabel} value={`+ ${fmt(roundOff)}`} />}
        <Divider />
        <Row testId="price-details-total" label={t('mweb.checkout.totalPayable')} value={total} bold />
      </Stack>
    </SheetRow>
  );
}
