import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import type { IPaymentRelease, PaymentReleaseKind } from '@modules/finance/finance/paymentRelease.model';
import { payoutStatementPdf } from '@modules/finance/finance/payoutStatement';
import { round2, toPaise } from '@utils/money';
import { WalletTransactionModel, WalletWithdrawalModel, type IWalletTransaction } from './wallet.model';
import { statementReferenceOf, statementStatusOf } from './walletStatement.service';

/**
 * What the wallet screens say about each ledger entry, read from the records
 * behind it. Nothing here moves or recalculates money: a payout's figures are
 * the ones frozen on its release, and they are shown only when they add up to
 * what the wallet was actually credited.
 */

export type WalletDeductionType = 'COMMISSION' | 'VENUE_BILL' | 'GST' | 'DUNCIT_SHARE' | 'NOT_APPROVED' | 'TDS' | 'TCS' | 'COMMISSION_GST';

export interface WalletDeduction {
  type: WalletDeductionType;
  pct: number | null;
  amount: number;
}

type ReleaseRecord = Pick<
  IPaymentRelease,
  '_id' | 'release_id' | 'kind' | 'status' | 'pod_title' | 'amount_requested' | 'breakdown' | 'tax' | 'commission_invoice'
>;

const line = (type: WalletDeductionType, amount: number | undefined, pct?: number): WalletDeduction => ({
  type,
  pct: pct ?? null,
  amount: round2(amount ?? 0),
});

/** The frozen figures of a release, in the order they were taken. */
function recordedFigures(release: ReleaseRecord): { gross: number; lines: WalletDeduction[] } | null {
  const b = release.breakdown;
  if (!b) return null;
  // v2 snapshots: this party's own share, less Duncit's commission from it.
  if (b.version >= 2) {
    return { gross: b.share_amount, lines: [line('COMMISSION', b.commission_amount, b.commission_pct)] };
  }
  const taxed = [line('GST', b.gst_amount, b.gst_pct), line('DUNCIT_SHARE', b.duncit_amount, b.duncit_pct)];
  if (release.kind === 'HOST_PAYMENT') {
    return { gross: b.collected_total, lines: [line('VENUE_BILL', b.venue_bill), ...taxed] };
  }
  return { gross: b.venue_bill, lines: taxed };
}

/**
 * Gross and deductions for one credit, or no gross when the frozen figures do
 * not add up to what was asked for. A venue whose commission was charged on top
 * of its price is paid its whole share, so that commission is not its deduction.
 */
export function payoutFigures(
  release: ReleaseRecord | undefined,
  credited: number
): { gross_amount: number | null; deductions: WalletDeduction[] } {
  if (!release) return { gross_amount: null, deductions: [] };
  const requested = toPaise(release.amount_requested);
  // GST on top of the commission, TDS and TCS recorded on the release come off after whatever Finance approved.
  const invoice = release.commission_invoice;
  const onTop = toPaise(invoice?.gst_on_top_amount);
  const tax = [
    line('COMMISSION_GST', onTop / 100, invoice?.gst_pct),
    line('TDS', release.tax?.tds_amount),
    line('TCS', release.tax?.tcs_amount),
  ].filter((t) => t.amount > 0);
  const withheld = requested - toPaise(credited) - toPaise(release.tax?.total_amount) - onTop;
  if (withheld < 0) return { gross_amount: null, deductions: [] };
  const notApproved = withheld > 0 ? [line('NOT_APPROVED', withheld / 100)] : [];
  const after = [...notApproved, ...tax];
  const recorded = recordedFigures(release);
  if (!recorded) return { gross_amount: null, deductions: after };
  const taken = recorded.lines.filter((entry) => entry.amount > 0);
  const gross = toPaise(recorded.gross);
  const total = taken.reduce((sum, entry) => sum + toPaise(entry.amount), 0);
  if (gross - total === requested) {
    return { gross_amount: round2(recorded.gross), deductions: [...taken, ...after] };
  }
  if (gross === requested) return { gross_amount: round2(recorded.gross), deductions: after };
  return { gross_amount: null, deductions: after };
}

/** The releases a payout statement PDF is drawn for: the ones the approval mail attaches it to. */
const STATEMENT_KINDS: ReadonlySet<PaymentReleaseKind> = new Set(['HOST_PAYMENT', 'VENUE_BILLING']);

const hasStatement = (release: ReleaseRecord | null | undefined): boolean =>
  !!release?.breakdown && release.status === 'APPROVED' && STATEMENT_KINDS.has(release.kind);

const unique = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];

async function releasesById(ids: string[]): Promise<Map<string, ReleaseRecord>> {
  if (ids.length === 0) return new Map();
  const { PaymentReleaseModel } = await import('@modules/finance/finance/paymentRelease.model');
  const rows = await PaymentReleaseModel.find({ release_id: { $in: ids } })
    .select('release_id kind status pod_title amount_requested breakdown tax commission_invoice')
    .lean<ReleaseRecord[]>();
  return new Map(rows.map((row) => [row.release_id, row]));
}

async function withdrawalStatuses(userId: Types.ObjectId, ids: string[]) {
  if (ids.length === 0) return new Map<string, { status: 'PENDING' | 'PAID' | 'REJECTED' }>();
  const rows = await WalletWithdrawalModel.find({ user_id: userId, withdrawal_id: { $in: ids } })
    .select('withdrawal_id status')
    .lean();
  return new Map(rows.map((row) => [row.withdrawal_id, { status: row.status }]));
}

/** The added fields of each ledger entry, in the order the entries came. */
export async function ledgerEntryDetails(userId: Types.ObjectId, docs: readonly IWalletTransaction[]) {
  const [releases, withdrawals] = await Promise.all([
    releasesById(unique(docs.map((d) => d.release_id))),
    withdrawalStatuses(userId, unique(docs.map((d) => d.withdrawal_id))),
  ]);
  return docs.map((doc) => {
    const release = releases.get(String(doc.release_id ?? ''));
    const earning = doc.source === 'POD_COMPLETION' ? release : undefined;
    return {
      reference: statementReferenceOf(doc),
      status: statementStatusOf(doc, withdrawals.get(String(doc.withdrawal_id ?? ''))),
      pod_title: earning?.pod_title ?? '',
      payout_kind: earning?.kind ?? null,
      ...payoutFigures(earning, doc.amount),
      has_payout_statement: hasStatement(earning),
      commission_invoice_release_id: earning?.commission_invoice ? String(earning._id) : null,
    };
  });
}

const paiseSum = (amounts: readonly number[]) => amounts.reduce((sum, value) => sum + toPaise(value), 0) / 100;

/** Requested withdrawals that are neither paid nor rejected. */
export async function onHoldAmount(userId: string): Promise<number> {
  const rows = await WalletWithdrawalModel.find({ user_id: new Types.ObjectId(userId), status: 'PENDING' })
    .select('amount')
    .lean();
  return paiseSum(rows.map((row) => row.amount));
}

/** Payouts raised for this person (or a venue they own) that Finance has not decided. */
export async function pendingPayoutsAmount(userId: string): Promise<number> {
  const owner = new Types.ObjectId(userId);
  const [{ PaymentReleaseModel }, { VenueModel }] = await Promise.all([
    import('@modules/finance/finance/paymentRelease.model'),
    import('@modules/venues/venue/venue.model'),
  ]);
  const venueIds = await VenueModel.find({ owner_user_id: owner }).distinct('_id');
  const rows = await PaymentReleaseModel.find({
    status: 'PENDING',
    $or: [
      { host_user_id: owner, kind: { $in: ['HOST_PAYMENT', 'CLUB_ADMIN', 'ECOMM_PAYMENT'] } },
      { venue_id: { $in: venueIds }, kind: { $in: ['VENUE_BILLING', 'VENUE_RENTAL'] } },
    ],
  })
    .select('amount_requested')
    .lean();
  return paiseSum(rows.map((row) => row.amount_requested));
}

const notFound = () => new GraphQLError('There is no payout statement for this entry', { extensions: { code: 'NOT_FOUND' } });

/** The payout statement behind one of the caller's OWN earnings; anyone else's id reads as not found. */
export async function payoutStatementFile(userId: string, transactionId: string) {
  if (!Types.ObjectId.isValid(transactionId)) throw notFound();
  const entry = await WalletTransactionModel.findOne({
    _id: new Types.ObjectId(transactionId),
    user_id: new Types.ObjectId(userId),
    source: 'POD_COMPLETION',
  });
  if (!entry?.release_id) throw notFound();
  const { PaymentReleaseModel } = await import('@modules/finance/finance/paymentRelease.model');
  const release = await PaymentReleaseModel.findOne({ release_id: entry.release_id });
  const breakdown = release?.breakdown;
  if (!release || !breakdown || !hasStatement(release)) throw notFound();
  const file = await payoutStatementPdf(release, breakdown, await getFinanceSettings());
  return {
    filename: file.filename,
    mime: file.contentType,
    content_base64: file.content.toString('base64'),
    transaction_count: 1,
  };
}
