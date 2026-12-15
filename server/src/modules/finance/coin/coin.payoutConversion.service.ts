import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { PaymentReleaseModel, type IPaymentRelease } from '@modules/finance/finance/paymentRelease.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';

/**
 * Loyalty › Duncit Coin › Payout Conversions.
 *
 * Duncit Coins are Duncit's loyalty programme, so Duncit — never the host or the
 * venue — pays for them. When a pod is completed, every coin its attended
 * bookings spent on tickets is converted at ₹1 and settled like cash; the amount
 * is frozen on the pod's HOST_PAYMENT release (`breakdown.coins_converted`).
 * Every completion writes exactly one HOST_PAYMENT release, so reading that kind
 * alone counts each pod once — the venue and club-admin releases carry the same
 * frozen figure and must not be added again.
 */
const CONVERTED = { kind: 'HOST_PAYMENT', 'breakdown.coins_converted': { $gt: 0 } };

export const CONVERSION_TABLE: TableEntityConfig = {
  searchFields: ['release_id', 'pod_title', 'beneficiary_name'],
  // Keyed by the row's own field names (what the table sends); `path` is the release field behind each.
  sortFields: {
    pod_title: 'pod_title',
    host_name: 'beneficiary_name',
    coins_converted: 'breakdown.coins_converted',
    host_payout: 'amount_requested',
    status: 'status',
    requested_at: 'requested_at',
  },
  filterFields: {
    status: { type: 'enum' },
    pod_title: { type: 'string' },
    host_name: { type: 'string', path: 'beneficiary_name' },
    coins_converted: { type: 'number', path: 'breakdown.coins_converted' },
    host_payout: { type: 'number', path: 'amount_requested' },
    requested_at: { type: 'date' },
  },
  defaultSort: { requested_at: -1 },
};

const iso = (d?: Date | null) => (d ? d.toISOString() : null);

const toRow = (d: IPaymentRelease) => ({
  id: String(d._id),
  release_id: d.release_id,
  batch_id: d.batch_id,
  pod_id: String(d.pod_id),
  pod_title: d.pod_title,
  host_user_id: d.host_user_id ? String(d.host_user_id) : null,
  host_name: d.beneficiary_name,
  // Every row matched breakdown.coins_converted > 0, so the snapshot is there.
  coins_converted: d.breakdown?.coins_converted,
  attended_total: d.breakdown?.attended_total,
  host_payout: d.amount_requested,
  status: d.status,
  requested_at: d.requested_at.toISOString(),
  reviewed_at: iso(d.reviewed_at),
});

export const coinPayoutConversionService = {
  /** One page of completed pods whose payout converted coins, newest first. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IPaymentRelease>(
      PaymentReleaseModel,
      CONVERTED,
      input,
      CONVERSION_TABLE
    );
    return { rows: docs.map(toRow), total, page, page_size };
  },

  /**
   * What Duncit has funded so far, by where the payout stands: APPROVED has been
   * paid, PENDING is waiting on Finance. A REJECTED release paid nothing, so it
   * counts in neither — the pod is completed again and a new release carries it.
   */
  async stats() {
    const [byStatus, finance] = await Promise.all([
      PaymentReleaseModel.aggregate<{ _id: string; coins: number; pods: number }>([
        { $match: { ...CONVERTED, status: { $in: ['APPROVED', 'PENDING'] } } },
        { $group: { _id: '$status', coins: { $sum: '$breakdown.coins_converted' }, pods: { $sum: 1 } } },
      ]),
      getFinanceSettings(),
    ]);
    const of = (status: string) => byStatus.find((row) => row._id === status);
    const round2 = (n: number) => Math.round(n * 100) / 100;
    return {
      converted_paid: round2(of('APPROVED')?.coins ?? 0),
      converted_pending: round2(of('PENDING')?.coins ?? 0),
      pods_paid: of('APPROVED')?.pods ?? 0,
      pods_pending: of('PENDING')?.pods ?? 0,
      currency_symbol: finance.currency_symbol,
    };
  },
};
