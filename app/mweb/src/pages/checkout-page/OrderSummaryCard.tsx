import type { ReactNode } from 'react';
import { Card, CardContent, Stack } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { formatMoney } from './checkoutMath';
import type { VenueCharge } from './VenueChargesDialog';
import VenueChargesBox from './VenueChargesBox';
import Row from './SummaryRow';
import CoinSummaryRows from './CoinSummaryRows';
import IncludedInTicket from './IncludedInTicket';
import OrderSummaryHeader from './OrderSummaryHeader';
import PriceDetails from './PriceDetails';
import { ROW_LINES_SX } from './RowCard';
import { exclusiveOfGstBill, round2, type CoinCheckoutSummary } from '@duncit/utils';
import { formatDateTime } from '../../utils/dateFormat';

/** One line of money taken off the bill — the Smart Incentive, a coupon, redeemed coins. */
export interface CheckoutDiscount {
  key: string;
  label: string;
  amount: number;
  testId?: string;
}

interface Props {
  pod: any;
  stateTitle?: string;
  /**
   * The breakup of what is ACTUALLY charged. When coins or a coupon are
   * applied the gross shrinks and the tax inside it shrinks with it — the
   * server re-quotes on the discounted amount — so this has to be the
   * discounted breakup or the GST row would describe money nobody pays.
   */
  breakup: any;
  /** The bill before any discount, for the ticket line above the deductions. */
  grossTotal?: number;
  /** Deductions (GST-inclusive) to list, net of GST, between the subtotal and the tax. */
  discounts?: CheckoutDiscount[];
  /** Seats picked on Pod Details — the total already multiplies by this. */
  seats?: number;
  /** Price of ONE seat, so the multiplied total below can be reconciled. */
  unitAmount?: number;
  /** Coins spent, left and earned on this bill. Absent hides the coin block. */
  coins?: CoinCheckoutSummary | null;
  /** What rounding the charge up to a whole rupee adds — on top of `breakup`,
   * which is the taxed value. Zero hides the row. */
  roundOff?: number;
  /** Rented items charged with the seat: their rows, and the money they add to the total. */
  rentals?: { rows: ReactNode; total: number } | null;
}

export default function OrderSummaryCard({
  pod,
  stateTitle,
  breakup,
  grossTotal,
  discounts = [],
  seats = 1,
  unitAmount = 0,
  coins = null,
  roundOff = 0,
  rentals = null,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // The buyer chose this on Pod Details and the ticket price is × it, so the
  // number has to be visible here — a silent multiplier reads as a wrong price.
  const seatsText =
    seats === 1 ? t('mweb.checkout.seatsOne') : t('mweb.checkout.seatsMany', { count: seats });
  const title = pod?.pod_title || stateTitle || t('mweb.checkout.podBooking');
  const when = formatDateTime(pod?.pod_date_time);
  const whenWhere = [when, pod?.zone_name].filter(Boolean).join(' · ');
  const fmt = (value: number) => formatMoney(breakup.currency, value);
  const media = (pod?.pod_images_and_videos ?? []).find((item: any) => item?.url);
  // Pod checkout is membership only — the ticket is the whole bill. Products
  // are purchased separately through the standalone product checkout. This is
  // the price BEFORE deductions, so the rows below have something to subtract
  // from; with no discount it is the payable, exactly as it always was.
  const ticketTotal = Number(grossTotal ?? breakup.total);
  // Read like a GST invoice: the discounts come off the value BEFORE tax, so
  // subtotal and discounts are excl. GST and the GST row is the tax charged.
  const bill = exclusiveOfGstBill(ticketTotal, discounts, breakup.subtotal, breakup.gstPct);
  // The ticket line says what the total multiplies: seats.
  const ticketLine = (() => {
    if (unitAmount > 0 && seats > 1) {
      const vars = { price: fmt(unitAmount), seats };
      return { label: t('mweb.checkout.ticketMultiplier', { vars }), value: fmt(unitAmount * seats) };
    }
    return { label: t('mweb.checkout.ticketPrice'), value: fmt(ticketTotal) };
  })();
  // Venue charges are paid directly at the venue — shown for transparency but
  // NOT added to the online "Total payable".
  const venueCharges: VenueCharge[] = pod?.place_charges ?? [];

  const total = fmt(round2(breakup.total + roundOff + (rentals?.total ?? 0)));
  const podBooking = t('mweb.checkout.podBooking');

  return (
    <Card data-testid="order-summary">
      <CardContent sx={{ p: 2 }}>
        <OrderSummaryHeader
          media={media}
          title={title}
          kind={title === podBooking ? '' : podBooking}
          seatsText={seatsText}
          whenWhere={whenWhere}
          amount={total}
        />
        <Stack spacing={1} sx={{ mt: 2 }}>
          <Row label={ticketLine.label} value={ticketLine.value} />
          {rentals?.rows}
          <Row testId="order-summary-total" label={t('mweb.checkout.totalPayable')} value={total} bold rolls />
          <CoinSummaryRows coins={coins} />
        </Stack>
        <Stack sx={{ mt: 1.5, ...ROW_LINES_SX }}>
          <PriceDetails ticket={ticketLine} bill={bill} breakup={breakup} roundOff={roundOff} total={total} fmt={fmt} />
          <VenueChargesBox charges={venueCharges} currency={breakup.currency} fmt={fmt} />
          <IncludedInTicket breakup={breakup} />
        </Stack>
      </CardContent>
    </Card>
  );
}
