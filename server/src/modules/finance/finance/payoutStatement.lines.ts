import { pctLabel } from '@services/pdf/gst';
import type { PayoutRow } from '@services/payout/payout.pdf';
import { toPaise } from '@utils/money';
import type { IPaymentRelease, IPaymentReleaseBreakdown } from './paymentRelease.model';

/**
 * The money lines of a payout statement. Every figure is one recorded on the
 * release, in paise, and they always add up to the net paid: what the recorded
 * figures do not explain is printed as its own "Adjustment" line.
 */

type Release = Pick<IPaymentRelease, 'kind' | 'approved_amount' | 'amount_requested' | 'tax' | 'commission_invoice'>;

interface Step {
  label: string;
  /** Signed: money taken off is negative. */
  paise: number;
}

/** What came off the sale, as a negative step; nothing taken, no line. */
const less = (label: string, paise: number): Step => ({ label, paise: -paise });

const named = (name: string, pct: number | undefined) => (pct ? `${name} (${pctLabel(pct)})` : name);

/** With no GSTIN on file the statement may not name GST, but tax an older settlement took still shows. */
const gstStep = (b: IPaymentReleaseBreakdown, registered: boolean): Step =>
  less(registered ? `GST (${pctLabel(b.gst_pct)})` : 'Other deductions', toPaise(b.gst_amount));

/** Version 1: a venue-bill reimbursement with the host paid a share of what was left. */
function firstSettlement(isHost: boolean, b: IPaymentReleaseBreakdown, registered: boolean) {
  const duncit = less(named(isHost ? 'Duncit Taken' : 'Duncit Cut', b.duncit_pct), toPaise(b.duncit_amount));
  const taxed = [gstStep(b, registered), duncit];
  if (!isHost) return { start: { label: 'Venue bill', paise: toPaise(b.venue_bill) }, steps: taxed };
  return {
    start: { label: 'Total collected', paise: toPaise(b.collected_total) },
    steps: [less('Venue bill', toPaise(b.venue_bill)), ...taxed],
  };
}

/** Version 2 on: the ticket waterfall for a host, the venue's own price for a venue. */
function settlement(isHost: boolean, b: IPaymentReleaseBreakdown, registered: boolean, requested: number) {
  const share = toPaise(b.share_amount);
  const commission = less(named('Duncit commission', b.commission_pct), toPaise(b.commission_amount));
  // A commission charged on top of the venue's price is not the venue's deduction.
  const own = !isHost && share === requested ? [] : [commission];
  if (!isHost) return { start: { label: 'Venue bill', paise: share }, steps: own };
  const venueShare = toPaise(b.pool_amount) - toPaise(b.club_admin_amount) - share;
  return {
    start: { label: 'Ticket money settled', paise: toPaise(b.gst_amount) + toPaise(b.net_amount) },
    steps: [
      gstStep(b, registered),
      less(named('Platform fee', b.platform_fee_pct), toPaise(b.platform_fee_amount)),
      less(named('Club admin cut', b.club_admin_pct), toPaise(b.club_admin_amount)),
      less('Venue share', venueShare),
      ...own,
    ],
  };
}

export function payoutStatementLines(release: Release, b: IPaymentReleaseBreakdown, registered: boolean): PayoutRow[] {
  const isHost = release.kind === 'HOST_PAYMENT';
  const requested = toPaise(release.amount_requested);
  const approved = toPaise(release.approved_amount ?? release.amount_requested);
  const { start, steps } =
    b.version >= 2 ? settlement(isHost, b, registered, requested) : firstSettlement(isHost, b, registered);
  const explained = steps.reduce((sum, step) => sum + step.paise, start.paise);
  const taken: Step[] = [
    ...steps,
    { label: 'Adjustment', paise: requested - explained },
    { label: 'Not approved by Finance', paise: approved - requested },
    less('TDS (income tax)', toPaise(release.tax?.tds_amount)),
    less('TCS (GST)', toPaise(release.tax?.tcs_amount)),
    less('GST on Duncit commission', toPaise(release.commission_invoice?.gst_on_top_amount)),
  ];
  // The lines add up to the net by construction: it is what is left after them.
  const net = taken.reduce((sum, step) => sum + step.paise, start.paise);
  return [
    { label: start.label, value: start.paise / 100, sign: '+' },
    ...taken
      .filter((step) => step.paise !== 0)
      .map((step) => ({ label: step.label, value: Math.abs(step.paise) / 100, sign: step.paise < 0 ? ('-' as const) : ('+' as const) })),
    { label: 'Your Payout', value: net / 100, sign: '=' },
  ];
}
