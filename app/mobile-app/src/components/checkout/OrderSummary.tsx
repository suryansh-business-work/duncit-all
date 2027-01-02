import type { ReactNode } from 'react';
import { YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueChargesRow } from '@/components/checkout/VenueChargesRow';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutPod } from '@/hooks/useCheckout';
import { coverImageUrl, exclusiveOfGstBill, round2, type CoinCheckoutSummary } from '@duncit/utils';
import { CoinSummaryRows } from '@/components/checkout/CoinSummaryRows';
import { IncludedInTicket } from '@/components/checkout/IncludedInTicket';
import { SummaryRow as Row } from '@/components/checkout/SummaryRow';
import type { CheckoutBreakup } from '@/utils/checkout-math';
import { formatMoney } from '@/utils/checkout-math';
import { formatDateTime } from '@/utils/date-format';
import { OrderSummaryHeader } from '@/components/checkout/OrderSummaryHeader';
import { PriceDetails } from '@/components/checkout/PriceDetails';
import { RowList } from '@/components/checkout/RowCard';

/** One line of money taken off the bill — the Smart Incentive, a coupon, redeemed coins. */
export interface CheckoutDiscount {
  key: string;
  label: string;
  amount: number;
  testID?: string;
}

/** Order summary with the inclusive fee/GST breakup — RN twin of mWeb's
 * OrderSummaryCard. Pod checkout is membership only: the subtotal is the whole
 * ticket, products are bought separately through the product checkout. */
export function OrderSummary({
  pod,
  breakup,
  grossTotal,
  discounts = [],
  seats = 1,
  unitAmount = 0,
  coins = null,
  roundOff = 0,
  rentals = null,
}: Readonly<{
  pod: CheckoutPod;
  /**
   * The breakup of what is ACTUALLY charged. When coins or a coupon are
   * applied the gross shrinks and the tax inside it shrinks with it — the
   * server re-quotes on the discounted amount — so this has to be the
   * discounted breakup or the GST row would describe money nobody pays.
   */
  breakup: CheckoutBreakup;
  /** The bill before any discount, for the line above the deductions. */
  grossTotal?: number;
  /** Deductions (GST-inclusive) to list, net of GST, between the subtotal and the tax. */
  discounts?: CheckoutDiscount[];
  /** Seats picked on Pod Details — the total already multiplies by this. */
  seats?: number;
  /** Price of ONE seat, so the multiplied total below can be reconciled. */
  unitAmount?: number;
  /** Coins spent, left and earned on this bill. Absent hides the coin block. */
  coins?: CoinCheckoutSummary | null;
  /** What rounding the charge up to a whole rupee adds, on top of `breakup`. Zero hides the row. */
  roundOff?: number;
  /** Rented items charged with the seat: their rows, and the money they add to the total. */
  rentals?: { rows: ReactNode; total: number } | null;
}>) {
  const { t } = useTranslation();
  // The buyer chose this on Pod Details and the ticket price is × it, so the
  // number has to be visible here — a silent multiplier reads as a wrong price.
  const seatsText =
    seats === 1 ? t('mweb.checkout.seatsOne') : t('mweb.checkout.seatsMany', { count: seats });
  const image = coverImageUrl(pod?.pod_images_and_videos);
  const fmt = (v: number) => formatMoney(breakup.currency, v);
  // The bill before deductions. With nothing applied it is the payable.
  const gross = Number(grossTotal ?? breakup.total);
  // Read like a GST invoice: the discounts come off the value BEFORE tax, so
  // subtotal and discounts are excl. GST and the GST row is the tax charged.
  const bill = exclusiveOfGstBill(gross, discounts, breakup.subtotal, breakup.gstPct);
  // The ticket line says what the total multiplies: seats.
  const ticketLine =
    seats > 1 && unitAmount > 0
      ? {
          label: t('mweb.checkout.ticketMultiplier', { vars: { price: fmt(unitAmount), seats } }),
          value: fmt(unitAmount * seats),
        }
      : { label: t('mweb.checkout.ticketPrice'), value: fmt(gross) };
  const total = fmt(round2(breakup.total + roundOff + (rentals?.total ?? 0)));
  const podBooking = t('mweb.checkout.podBooking');
  const title = pod?.pod_title || podBooking;
  const when = pod?.pod_date_time ? formatDateTime(pod.pod_date_time) : '';
  const whenWhere = [when, pod?.zone_name].filter(Boolean).join(' · ');

  return (
    <SurfaceCard testID="order-summary" gap={8}>
      <OrderSummaryHeader
        image={image}
        title={title}
        kind={title === podBooking ? '' : podBooking}
        seatsText={seatsText}
        whenWhere={whenWhere}
        amount={total}
      />
      <YStack height={1} backgroundColor="$borderColor" marginVertical={4} />
      <Row label={ticketLine.label} value={ticketLine.value} />
      {rentals?.rows}
      <Row label={t('mweb.checkout.totalPayable')} value={total} bold rolls />
      <CoinSummaryRows coins={coins} />
      <RowList>
        <PriceDetails
          ticket={ticketLine}
          bill={bill}
          breakup={breakup}
          roundOff={roundOff}
          total={total}
          fmt={fmt}
        />
        <VenueChargesRow charges={pod?.place_charges ?? []} currency={breakup.currency} />
        <IncludedInTicket breakup={breakup} />
      </RowList>
    </SurfaceCard>
  );
}
