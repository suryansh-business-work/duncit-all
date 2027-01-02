import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { CONSUMED_REDEMPTION, redeemerFilter, releaseCoupon, reserveCoupon, spendCoupon } from './coupon.holds';
import { CouponModel, type CouponScope, type ICoupon } from './coupon.model';
import { PaymentModel, type IPayment } from '@modules/finance/payment/payment.model';
import { RAZORPAY_ID_SEARCH_FIELDS } from '@modules/finance/payment/payment.gatewayIds';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { roundAmount as round2 } from '@utils/money';

const iso = (d?: Date | null) => (d ? d.toISOString() : null);

const toPub = (c: ICoupon) => ({
  id: String(c._id),
  code: c.code,
  description: c.description ?? '',
  discount_pct: c.discount_pct,
  scope: c.scope,
  pod_id: c.pod_id ? String(c.pod_id) : null,
  valid_from: iso(c.valid_from),
  valid_until: iso(c.valid_until),
  max_uses: c.max_uses,
  per_user_limit: c.per_user_limit,
  min_order_amount: c.min_order_amount,
  used_count: c.used_count,
  is_active: c.is_active,
  product_ids: (c.product_ids ?? []).map(String),
  show_on_store: c.show_on_store === true,
  new_customers_only: c.new_customers_only === true,
  created_at: c.created_at.toISOString(),
  updated_at: c.updated_at.toISOString(),
});

const toDate = (v?: string | null) => (v ? new Date(v) : null);

/** What a coupon sent to chosen members adds to one made in the console. */
export type CouponExtra = Pick<ICoupon, 'valid_until' | 'member_only' | 'timed_offer'> & Pick<Partial<ICoupon>, 'member_ids'>;

/** Whether a member-only code was sent to this account. A guest never was. */
const sentTo = async (couponId: unknown, userId?: string | null) =>
  !!userId && !!(await CouponModel.exists({ _id: couponId, member_ids: userId }));

/** Well-formed product ids only; a code that is not STORE-scoped applies to no products at all. */
const productIdsOf = (scope: string, ids: unknown) =>
  scope === 'STORE' && Array.isArray(ids)
    ? [...new Set(ids.map(String).filter((id) => Types.ObjectId.isValid(id)))].slice(0, 100).map((id) => new Types.ObjectId(id))
    : [];

/** Allowlists for the shared table engine (couponsTable / couponsForPodTable — DUNCIT TABLE CONTRACT v1). */
const COUPON_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['code', 'description'],
  sortFields: {
    code: 'code',
    discount_pct: 'discount_pct',
    valid_from: 'valid_from',
    valid_until: 'valid_until',
    used_count: 'used_count',
    is_active: 'is_active',
    created_at: 'created_at',
    scope: 'scope',
  },
  filterFields: {
    code: { type: 'string' },
    scope: { type: 'enum' },
    pod_id: { type: 'string' },
    is_active: { type: 'boolean' },
    discount_pct: { type: 'number' },
    used_count: { type: 'number' },
    valid_from: { type: 'date' },
    valid_until: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/**
 * A redemption is a payment that carried the code and reached a paid state.
 * REFUNDED belongs beside SUCCESS: the money came back, but the code was spent
 * — `used_count` still counts it — and dropping it would leave the history
 * table short of the counter printed above it.
 */
const REDEEMED_STATUSES = ['SUCCESS', 'REFUNDED'];

/** Allowlists for the redemption table (DUNCIT TABLE CONTRACT v1). */
const REDEMPTION_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['user_name', 'user_email', 'payment_id', 'invoice_no', 'description', ...RAZORPAY_ID_SEARCH_FIELDS],
  sortFields: {
    user_name: 'user_name',
    description: 'description',
    total: 'total',
    coupon_discount: 'coupon_discount',
    status: 'status',
    payment_id: 'payment_id',
    paid_at: 'paid_at',
    created_at: 'created_at',
  },
  filterFields: {
    user_name: { type: 'string' },
    description: { type: 'string' },
    payment_id: { type: 'string' },
    status: { type: 'enum' },
    total: { type: 'number' },
    coupon_discount: { type: 'number' },
    paid_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const toRedemption = (p: IPayment) => ({
  id: String(p._id),
  payment_id: p.payment_id,
  invoice_no: p.invoice_no,
  user_id: p.user_id ? String(p.user_id) : null,
  user_name: p.user_name,
  user_email: p.user_email,
  user_phone: p.user_phone,
  pod_id: p.pod_id ? String(p.pod_id) : null,
  description: p.description ?? '',
  total: p.total,
  coupon_discount: p.coupon_discount ?? 0,
  status: p.status,
  paid_at: iso(p.paid_at),
  created_at: p.created_at.toISOString(),
});

function buildDoc(input: any) {
  return {
    code: String(input.code).toUpperCase().trim(),
    description: input.description ?? '',
    discount_pct: input.discount_pct,
    scope: input.scope,
    pod_id: input.scope === 'POD' && input.pod_id ? new Types.ObjectId(input.pod_id) : null,
    valid_from: toDate(input.valid_from),
    valid_until: toDate(input.valid_until),
    max_uses: input.max_uses ?? null,
    per_user_limit: input.per_user_limit ?? null,
    min_order_amount: input.min_order_amount ?? 0,
    is_active: input.is_active !== false,
    product_ids: productIdsOf(input.scope, input.product_ids),
    show_on_store: input.scope === 'STORE' && input.show_on_store === true,
    new_customers_only: input.scope === 'STORE' && input.new_customers_only === true,
  };
}

export interface CouponEvaluation {
  ok: boolean;
  message: string | null;
  coupon: ICoupon | null;
  discount_pct: number;
  original_total: number;
  discount_amount: number;
  final_total: number;
}

/**
 * Evaluate a coupon against an order. `amount` is the gross payable (pod amount +
 * selected products) which equals the user-facing total. Returns the discount
 * breakdown, or ok:false with a reason. Pure read — no mutation.
 */
/**
 * Where a coupon is being redeemed. The pet store passes `channel: 'STORE'` —
 * the only checkout a STORE-scoped coupon opens — and, for a guest with no
 * account, the email the per-person limit is counted against.
 */
export interface CouponRedeemContext {
  channel?: 'STORE';
  email?: string | null;
}

/** Why an active coupon's own terms (scope, window, minimum, usage cap) rule
 * this order out, or null when they all allow it. */
function couponTermsRejection(
  coupon: ICoupon,
  podId: string | null,
  original: number,
  channel: CouponRedeemContext['channel']
): string | null {
  if (coupon.scope === 'POD' && String(coupon.pod_id) !== String(podId))
    return 'This coupon is not valid for this pod';
  if (coupon.scope === 'STORE' && channel !== 'STORE')
    return 'This coupon is only valid on the Duncit Pet Store';

  const now = Date.now();
  if (coupon.valid_from && now < coupon.valid_from.getTime()) return 'Coupon is not active yet';
  if (coupon.valid_until && now > coupon.valid_until.getTime()) return 'Coupon has expired';
  if (coupon.min_order_amount && original < coupon.min_order_amount)
    return `Minimum order of ₹${coupon.min_order_amount} required`;
  if (coupon.max_uses != null && coupon.used_count >= coupon.max_uses)
    return 'Coupon usage limit reached';
  return null;
}

/** Whether this buyer has a paid (or booked cash-on-delivery) pet-store order behind them. */
const hasStoreOrder = (redeemer: Record<string, unknown>) =>
  PaymentModel.exists({ ...redeemer, 'metadata.source': 'store_checkout', $and: [CONSUMED_REDEMPTION] });

async function evaluate(
  code: string,
  podId: string | null,
  amount: number,
  userId?: string | null,
  redeem?: CouponRedeemContext
): Promise<CouponEvaluation> {
  const original = round2(Math.max(0, Number(amount) || 0));
  const fail = (message: string): CouponEvaluation => ({
    ok: false,
    message,
    coupon: null,
    discount_pct: 0,
    original_total: original,
    discount_amount: 0,
    final_total: original,
  });

  const coupon = await CouponModel.findOne({ code: String(code).toUpperCase().trim() });
  if (!coupon?.is_active) return fail('Invalid or inactive coupon code');
  const rejection = couponTermsRejection(coupon, podId, original, redeem?.channel);
  if (rejection) return fail(rejection);
  if (coupon.member_only && !(await sentTo(coupon._id, userId)))
    return fail('This coupon was sent to other members');
  const redeemer = redeemerFilter(userId, redeem?.email);
  if (coupon.per_user_limit != null && redeemer) {
    const used = await PaymentModel.countDocuments({
      ...redeemer,
      coupon_code: coupon.code,
      ...CONSUMED_REDEMPTION,
    });
    if (used >= coupon.per_user_limit) return fail('You have already used this coupon');
  }

  if (coupon.new_customers_only && redeemer && (await hasStoreOrder(redeemer)))
    return fail('This coupon is only for a first order');

  // A coupon comes off in WHOLE rupees, rounded DOWN. Paise are the reason a
  // ₹399 ticket at 10% used to leave ₹359.10 — a bill Duncit Coins (whole
  // rupees, always) can never clear, so the buyer was left holding a 10-paise
  // remainder the gateway would not even accept. Flooring keeps the deduction
  // at or under the stated percentage, so nobody is ever over-credited, and it
  // keeps a whole-rupee price whole all the way to the total payable.
  const discount_amount = Math.floor(round2((original * coupon.discount_pct) / 100));
  const final_total = round2(Math.max(0, original - discount_amount));
  return {
    ok: true,
    message: null,
    coupon,
    discount_pct: coupon.discount_pct,
    original_total: original,
    discount_amount,
    final_total,
  };
}

async function mustFind(id: string) {
  const doc = await CouponModel.findById(id);
  if (!doc) throw new GraphQLError('Coupon not found', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

export const couponService = {
  toPub,
  evaluate,

  async list(filter?: { scope?: string; pod_id?: string; is_active?: boolean; search?: string }) {
    const q: any = {};
    if (filter?.scope) q.scope = filter.scope;
    if (filter?.pod_id) q.pod_id = new Types.ObjectId(filter.pod_id);
    if (filter?.is_active != null) q.is_active = filter.is_active;
    if (filter?.search) {
      const r = new RegExp(filter.search.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'i');
      q.$or = [{ code: r }, { description: r }];
    }
    const docs = await CouponModel.find(q).sort({ created_at: -1 });
    return docs.map(toPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the couponsTable query. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ICoupon>(
      CouponModel,
      {},
      input,
      COUPON_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /** Table sibling of couponsForPod — same $or scope (this pod + GLOBAL) as a
   * baseFilter, so client filters can never widen it to other pods' coupons. */
  async tableForPod(podId: string, input?: TableQueryInput | null) {
    const base = { $or: [{ pod_id: new Types.ObjectId(podId) }, { scope: 'GLOBAL' }] };
    const { docs, total, page, page_size } = await runTableQuery<ICoupon>(
      CouponModel,
      base,
      input,
      COUPON_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  /** Table of one scope's coupons — the pet store's console lists only STORE codes,
   * and the base filter keeps a client filter from ever widening it. */
  async tableForScope(scope: CouponScope, input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ICoupon>(
      CouponModel,
      { scope },
      input,
      COUPON_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async getById(id: string) {
    const d = await CouponModel.findById(id);
    return d ? toPub(d) : null;
  },

  /** The figures a coupon's detail page states above its redemption table.
   * `used_count` is the coupon's own counter — the finalizer owns it — while
   * the money and the buyers are derived from the payments that spent it. */
  async stats(id: string) {
    const coupon = await mustFind(id);
    const [fs, agg] = await Promise.all([
      getFinanceSettings(),
      PaymentModel.aggregate([
        { $match: { coupon_code: coupon.code, status: { $in: REDEEMED_STATUSES } } },
        {
          $group: {
            _id: null,
            total_discount: { $sum: '$coupon_discount' },
            order_value: { $sum: '$total' },
            users: { $addToSet: '$user_id' },
            last_redeemed_at: { $max: '$created_at' },
          },
        },
      ]),
    ]);
    const row = agg[0];
    return {
      used_count: coupon.used_count,
      unique_users: row?.users?.length ?? 0,
      total_discount: round2(row?.total_discount ?? 0),
      order_value: round2(row?.order_value ?? 0),
      remaining_uses:
        coupon.max_uses == null ? null : Math.max(0, coupon.max_uses - coupon.used_count),
      last_redeemed_at: iso(row?.last_redeemed_at ?? null),
      currency_symbol: fs.currency_symbol,
    };
  },

  /** Server-side table page of the payments that spent this coupon. The code —
   * not the id — is what a payment records, so the coupon is read first. */
  async redemptionsTable(id: string, input?: TableQueryInput | null) {
    const coupon = await mustFind(id);
    const base = { coupon_code: coupon.code, status: { $in: REDEEMED_STATUSES } };
    const { docs, total, page, page_size } = await runTableQuery<IPayment>(
      PaymentModel,
      base,
      input,
      REDEMPTION_TABLE_CONFIG
    );
    return { rows: docs.map(toRedemption), total, page, page_size };
  },

  async listForPod(podId: string) {
    const docs = await CouponModel.find({
      $or: [{ pod_id: new Types.ObjectId(podId) }, { scope: 'GLOBAL' }],
    }).sort({ created_at: -1 });
    return docs.map(toPub);
  },

  // Active + currently-valid coupons a shopper can apply: every GLOBAL coupon
  // plus the ones scoped to this pod. Public (checkout "available coupons"); a
  // member-only code is listed to the accounts it was sent to and nobody else.
  async listAvailableForPod(podId?: string | null, userId?: string | null) {
    const now = new Date();
    const scopes: any[] = [{ scope: 'GLOBAL' }];
    if (podId && Types.ObjectId.isValid(podId)) {
      scopes.push({ scope: 'POD', pod_id: new Types.ObjectId(podId) });
    }
    const docs = await CouponModel.find({
      is_active: true,
      $or: scopes,
      $and: [
        { $or: [{ valid_from: null }, { valid_from: { $lte: now } }] },
        { $or: [{ valid_until: null }, { valid_until: { $gte: now } }] },
        { $or: [{ member_only: { $ne: true } }, ...(userId ? [{ member_ids: new Types.ObjectId(userId) }] : [])] },
      ],
    }).sort({ discount_pct: -1 });
    return docs.map(toPub);
  },

  async create(input: any, extra?: CouponExtra) {
    const existing = await CouponModel.findOne({ code: String(input.code).toUpperCase().trim() });
    if (existing)
      throw new GraphQLError('A coupon with this code already exists', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    const doc = await CouponModel.create({ ...buildDoc(input), ...extra });
    return toPub(doc);
  },

  async update(id: string, input: any) {
    const doc = await CouponModel.findById(id);
    if (!doc) throw new GraphQLError('Coupon not found', { extensions: { code: 'NOT_FOUND' } });
    const merged = buildDoc({ ...toPub(doc), ...input, scope: input.scope ?? doc.scope });
    if (input.code && merged.code !== doc.code) {
      const clash = await CouponModel.findOne({ code: merged.code, _id: { $ne: doc._id } });
      if (clash)
        throw new GraphQLError('A coupon with this code already exists', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
    }
    Object.assign(doc, merged);
    await doc.save();
    return toPub(doc);
  },

  async remove(id: string) {
    const res = await CouponModel.deleteOne({ _id: id });
    return res.deletedCount > 0;
  },

  /** Evaluate for the public preview, attaching the currency symbol. */
  async preview(input: { code: string; pod_id?: string | null; amount: number }, userId?: string) {
    const fs = await getFinanceSettings();
    const result = await evaluate(input.code, input.pod_id ?? null, input.amount, userId);
    return {
      ok: result.ok,
      message: result.message,
      code: result.ok ? result.coupon?.code ?? null : null,
      discount_pct: result.ok ? result.discount_pct : null,
      original_total: result.original_total,
      discount_amount: result.discount_amount,
      final_total: result.final_total,
      currency_symbol: fs.currency_symbol,
    };
  },

  /** Hold one use for a checkout about to be paid, and give it back when it is not. */
  reserve: reserveCoupon,
  release: releaseCoupon,

  /**
   * Count the redemption of a paid checkout, never past the coupon's limits.
   *
   * Runs inside the finalizer's transaction, so `used_count` and the payment
   * that consumed the coupon can never disagree: it used to be a separate call
   * at each checkout call site, skipped entirely whenever finalization threw.
   */
  recordRedemption: spendCoupon,
};
