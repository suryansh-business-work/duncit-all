import { useQuery } from '@apollo/client/react';
import { Box, Divider, Stack, Typography } from '@mui/material';
import { formatMoney } from '@duncit/utils';
import { POD_COIN_TOTALS, PUBLIC_FINANCE_SETTINGS } from '../queries';
import { useTranslation } from '@duncit/app-settings';

interface BreakdownLine {
  key: string;
  label: string;
  value: string;
  bold?: boolean;
}

type Translate = ReturnType<typeof useTranslation>['t'];

/** The live pod totals that explain why "Customer collected" sits below face value. */
interface PodMoneyNotes {
  coins_redeemed_total: number;
  coins_earned_total: number;
  smart_incentive_total: number;
}

const partyLabelByKind = (t: Translate): Record<string, string> => ({
  HOST_PAYMENT: t('finance.paymentRelease.hostAmountPoolRemainder'),
  CLUB_ADMIN: t('finance.paymentRelease.clubAdminCutOffThePool'),
});

/** A venue payout whose agreed price already held Duncit's commission (frozen at
 * completion): its amount is after the commission, so the commission is shown as
 * included rather than taken off. Older releases, commission on top and every
 * other party keep the "− Commission" line. */
interface CommissionFields {
  commission_pct?: number | null;
  commission_amount: number;
  venue_commission_inclusive?: boolean | null;
}

const commissionLine = (b: CommissionFields, kind: string, money: (n: number) => string, t: Translate): BreakdownLine => {
  const pct = Number(b.commission_pct || 0).toFixed(2);
  if (kind === 'VENUE_BILLING' && b.venue_commission_inclusive) {
    return { key: 'commission', label: t('finance.paymentRelease.venueCommissionIncluded', { vars: { pct } }), value: money(b.commission_amount) };
  }
  return { key: 'commission', label: `− Commission (${pct}%)`, value: `− ${money(b.commission_amount)}` };
};

const buildV2Lines = (b: any, kind: string, sym: string, t: Translate): BreakdownLine[] => {
  const money = (n: number) => formatMoney(n, { symbol: sym, decimals: 2, grouping: false });
  const partyLabel = partyLabelByKind(t)[kind] ?? t('finance.paymentRelease.venueAmountBookedSlotPrice');
  // Attendance is what the payout stands on: a pod settles on the seats a host
  // scanned in, so "collected" and "settled on" can legitimately differ. Both
  // are shown — a reviewer seeing only the smaller number would read a correct
  // payout as a shortfall. Frozen at completion, so a later scan cannot move it.
  const attendanceLines: BreakdownLine[] =
    Number(b.booked_seats || 0) > 0
      ? [
          {
            key: 'attendance',
            label: t('finance.paymentRelease.attendanceAtCompletion'),
            value: `${Number(b.attended_seats || 0)} of ${Number(b.booked_seats)} seats`,
          },
          { key: 'attended-total', label: t('finance.paymentRelease.settledOnAttendedSeats'), value: money(b.attended_total) },
        ]
      : [];
  return [
    { key: 'collected', label: t('finance.paymentRelease.customerCollected'), value: money(b.collected_total) },
    ...attendanceLines,
    { key: 'gst', label: `− GST (${Number(b.gst_pct || 0).toFixed(2)}%)`, value: `− ${money(b.gst_amount)}` },
    { key: 'fee', label: `− Platform fee (${Number(b.platform_fee_pct || 0).toFixed(2)}%)`, value: `− ${money(b.platform_fee_amount)}` },
    { key: 'pool', label: t('finance.common.remainingPool'), value: money(b.pool_amount) },
    { key: 'party', label: partyLabel, value: money(b.share_amount) },
    commissionLine(b, kind, money, t),
    { key: 'payout', label: t('finance.paymentRelease.payout'), value: money(b.payout_amount), bold: true },
    { key: 'duncit', label: t('finance.paymentRelease.duncitRevenuePodTotal'), value: money(b.duncit_revenue) },
  ];
};

const buildV1Lines = (b: any, sym: string, t: Translate): BreakdownLine[] => {
  const money = (n: number) => formatMoney(n, { symbol: sym, decimals: 2, grouping: false });
  return [
    { key: 'collected', label: t('finance.paymentRelease.customerCollected'), value: money(b.collected_total) },
    { key: 'venue-bill', label: t('finance.paymentRelease.venueBill'), value: money(b.venue_bill) },
    { key: 'gst', label: `− GST (${Number(b.gst_pct || 0).toFixed(2)}%)`, value: `− ${money(b.gst_amount)}` },
    { key: 'duncit', label: `− Duncit cut (${Number(b.duncit_pct || 0).toFixed(2)}%)`, value: `− ${money(b.duncit_amount)}` },
    { key: 'payout', label: `Payout (${Number(b.payout_pct || 0).toFixed(2)}%)`, value: money(b.payout_amount), bold: true },
  ];
};

/** Read-only settlement lines shown in the review dialog. v2 = the pool
 * waterfall; v1 = the legacy venue-bill snapshot. */
export default function ReleaseBreakdownLines({ request }: Readonly<{ request: any }>) {
  const { t } = useTranslation();
  const settings = useQuery<{ publicFinanceSettings: { currency_symbol: string } }>(
    PUBLIC_FINANCE_SETTINGS,
    { fetchPolicy: 'cache-first' },
  );
  // Read live rather than from the frozen snapshot: coins were never part of
  // the settlement record, and back-filling one would rewrite money history.
  // They explain the COLLECTED figure at the top of the waterfall — the pod
  // banked less than the tickets' face value because coins cut the gross.
  // The Smart Incentive discounts ride on the same read for the same reason:
  // they came off the ticket money before it was collected.
  const coins = useQuery<{ podFinanceBreakdown: PodMoneyNotes }>(POD_COIN_TOTALS, {
    variables: { podId: request?.pod_id },
    skip: !request?.pod_id,
    fetchPolicy: 'cache-first',
  });
  const breakdown = request?.breakdown;
  if (!breakdown) return null;

  const sym = settings.data?.publicFinanceSettings?.currency_symbol ?? '';
  const notes = coins.data?.podFinanceBreakdown;
  const lines = breakdown.version >= 2
    ? buildV2Lines(breakdown, request.kind, sym, t)
    : buildV1Lines(breakdown, sym, t);

  return (
    <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          fontWeight: 700
        }}>
        Settlement breakdown
      </Typography>
      <Stack spacing={0.5} sx={{ mt: 1 }} divider={<Divider flexItem />}>
        {lines.map((line) => (
          <Stack key={line.key} direction="row" sx={{
            justifyContent: "space-between"
          }}>
            <Typography variant="body2" sx={{
              fontWeight: line.bold ? 700 : 400
            }}>{line.label}</Typography>
            <Typography variant="body2" sx={{
              fontWeight: line.bold ? 700 : 400
            }}>{line.value}</Typography>
          </Stack>
        ))}
      </Stack>
      {request.kind === 'VENUE_BILLING' && breakdown.venue_gst_inclusive &&
        noteLine(t('finance.paymentRelease.venueGstIncluded'))}
      {coinsNote(notes, t)}
      {discountNote(notes?.smart_incentive_total, sym, (amount) =>
        t('finance.paymentRelease.smartIncentiveNote', { vars: { amount } }),
      )}
    </Box>
  );
}

/** A caption under the settlement lines explaining a figure in them. */
function noteLine(text: string) {
  return (
    <Typography
      variant="caption"
      sx={{
        color: "text.secondary",
        display: 'block',
        mt: 1
      }}>
      {text}
    </Typography>
  );
}

/** One line naming a discount already off the collected total — the Smart
 * Incentive — or nothing when no booking on the pod got it. `text` words the
 * formatted amount, so the discount keeps its own literal key. */
function discountNote(value: number | undefined, sym: string, text: (amount: string) => string) {
  const total = Math.max(0, Number(value) || 0);
  if (total === 0) return null;
  return noteLine(text(formatMoney(total, { symbol: sym, decimals: 2, grouping: false })));
}

/** One line naming both halves of the pod's coin movement, or nothing when the
 * pod never saw a coin — two zeroes under a settlement say less than silence. */
function coinsNote(
  totals: { coins_redeemed_total: number; coins_earned_total: number } | undefined,
  t: Translate,
) {
  const spent = Math.max(0, Math.floor(Number(totals?.coins_redeemed_total) || 0));
  const earned = Math.max(0, Math.floor(Number(totals?.coins_earned_total) || 0));
  if (spent === 0 && earned === 0) return null;
  return noteLine(t('finance.paymentRelease.coinsNote', { vars: { spent, earned } }));
}
