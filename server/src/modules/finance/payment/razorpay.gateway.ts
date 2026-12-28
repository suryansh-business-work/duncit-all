import crypto from 'node:crypto';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { outboundFetch } from '@utils/outboundFetch';

/**
 * Razorpay gateway — thin REST wrapper. Credentials are owned by the Tech
 * portal (RAZORPAY env category), never `.env`, so they are always read fresh
 * via {@link getRuntimeEnvValue}. No SDK dependency: order creation is a single
 * REST call and signature checks are plain HMAC.
 *
 * The category can hold several accounts. Every call takes an optional
 * `account` — a Tech-portal entry id, chosen by a surface such as the pet
 * store and frozen on the payment — and falls back to the category's default.
 * A payment is always verified and reconciled with the account that opened it.
 */
const RAZORPAY_API = 'https://api.razorpay.com/v1';

export interface RazorpayKeys {
  keyId: string;
  keySecret: string;
}

/**
 * A Tech-portal RAZORPAY entry id; empty means the category's default entry.
 * A partner's OWN account (a venue's food orders) passes its keys directly —
 * that money never touches a Tech-portal entry.
 */
export type RazorpayAccount = string | RazorpayKeys | null | undefined;

/** One chosen account's keys, or null when the entry is gone, switched off or half-filled. */
async function findAccountKeys(account: string): Promise<RazorpayKeys | null> {
  const entry = Types.ObjectId.isValid(account)
    ? await EnvEntryModel.findOne({ _id: account, category: 'RAZORPAY', is_active: true }).lean()
    : null;
  const config = (entry?.config ?? {}) as Record<string, unknown>;
  const keyId = typeof config.key_id === 'string' ? config.key_id : '';
  const keySecret = typeof config.key_secret === 'string' ? config.key_secret : '';
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

/** One chosen account's credentials — it must still exist and be switched on. */
async function accountKeys(account: string): Promise<RazorpayKeys> {
  const keys = await findAccountKeys(account);
  if (!keys) {
    throw new GraphQLError('The Razorpay account chosen for this payment is missing or switched off in the Tech portal.', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }
  return keys;
}

/**
 * Whether a sheet can be opened at all: the chosen account's keys, or — with no
 * account — a Razorpay key id in the Tech portal. A surface asks this BEFORE it
 * falls back to Finance's dummy mode, so a live gateway is never skipped.
 */
export async function isRazorpayConfigured(account?: RazorpayAccount): Promise<boolean> {
  if (account && typeof account === 'object') return !!(account.keyId && account.keySecret);
  if (account) return !!(await findAccountKeys(account));
  return !!(await getRuntimeEnvValue('RAZORPAY_KEY_ID'));
}

/** Active Razorpay credentials, or a clear error when the gateway is not set up. */
export async function getRazorpayKeys(account?: RazorpayAccount): Promise<RazorpayKeys> {
  if (account && typeof account === 'object') return account;
  if (account) return accountKeys(account);
  const [keyId, keySecret] = await Promise.all([
    getRuntimeEnvValue('RAZORPAY_KEY_ID'),
    getRuntimeEnvValue('RAZORPAY_KEY_SECRET'),
  ]);
  if (!keyId || !keySecret) {
    throw new GraphQLError('Razorpay is not configured. Add the keys in the Tech portal.', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }
  return { keyId, keySecret };
}

/** Create a Razorpay order. `amountPaise` is the integer amount in the smallest
 * currency unit. Returns the gateway order id. */
export async function createRazorpayOrder(args: {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
  account?: RazorpayAccount;
}): Promise<{ id: string }> {
  const { keyId, keySecret } = await getRazorpayKeys(args.account);
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await outboundFetch('Razorpay', `${RAZORPAY_API}/orders`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: args.amountPaise,
      currency: args.currency,
      receipt: args.receipt,
      notes: args.notes ?? {},
    }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json?.id) {
    // Make a 401 unmistakably about the gateway keys, not the user's session.
    const detail = json?.error?.description || `HTTP ${res.status}`;
    const msg =
      res.status === 401
        ? `Razorpay authentication failed — check the Key ID / Key Secret in the Tech portal (${detail})`
        : `Razorpay order failed: ${detail}`;
    throw new GraphQLError(msg, { extensions: { code: 'BAD_GATEWAY' } });
  }
  return { id: String(json.id) };
}

/**
 * One Razorpay payment as far as refunds and evidence checks read it. Card,
 * contact and VPA details are deliberately NOT carried: nothing downstream needs
 * them and they must never reach a log or an event trail.
 */
export interface RazorpayPaymentSummary {
  id: string;
  /** created | authorized | captured | refunded | failed */
  status: string;
  /** Paise. */
  amount: number;
  /** Paise already refunded on this payment. */
  amount_refunded: number;
  order_id: string;
  /** Bank-side references a buyer may quote: RRN, UPI transaction id, bank transaction id. */
  references: string[];
  error_code: string;
  error_description: string;
}

interface RazorpayPaymentJson {
  id?: unknown;
  status?: unknown;
  amount?: unknown;
  amount_refunded?: unknown;
  order_id?: unknown;
  error_code?: unknown;
  error_description?: unknown;
  acquirer_data?: Record<string, unknown> | null;
  error?: { description?: string };
}

const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

const toPaymentSummary = (item: RazorpayPaymentJson): RazorpayPaymentSummary => {
  const acquirer = item?.acquirer_data ?? {};
  return {
    id: text(item?.id),
    status: text(item?.status),
    amount: Number(item?.amount ?? 0),
    amount_refunded: Number(item?.amount_refunded ?? 0),
    order_id: text(item?.order_id),
    references: ['rrn', 'upi_transaction_id', 'bank_transaction_id']
      .map((key) => text(acquirer[key]).trim())
      .filter(Boolean),
    error_code: text(item?.error_code),
    error_description: text(item?.error_description),
  };
};

/** Payments Razorpay has recorded against one order — the source of truth when a
 * client disappeared before it could verify. */
export async function fetchRazorpayOrderPayments(
  orderId: string,
  account?: RazorpayAccount
): Promise<RazorpayPaymentSummary[]> {
  const { keyId, keySecret } = await getRazorpayKeys(account);
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await outboundFetch('Razorpay', `${RAZORPAY_API}/orders/${orderId}/payments`, {
    headers: { Authorization: auth },
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = json?.error?.description || `HTTP ${res.status}`;
    throw new GraphQLError(`Razorpay order lookup failed: ${detail}`, {
      extensions: { code: 'BAD_GATEWAY' },
    });
  }
  const items: RazorpayPaymentJson[] = Array.isArray(json?.items) ? json.items : [];
  return items.map(toPaymentSummary);
}

/** One payment, live from Razorpay — what a refund re-checks right before it sends money. */
export async function fetchRazorpayPayment(
  paymentId: string,
  account?: RazorpayAccount,
  /** Give up after this long: a buyer is waiting on the answer. */
  timeoutMs?: number
): Promise<RazorpayPaymentSummary> {
  const { keyId, keySecret } = await getRazorpayKeys(account);
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await outboundFetch('Razorpay', `${RAZORPAY_API}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: auth },
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  const json = ((await res.json().catch(() => ({}))) ?? {}) as RazorpayPaymentJson;
  if (!res.ok || !json.id) {
    const detail = json.error?.description || `HTTP ${res.status}`;
    throw new GraphQLError(`Razorpay payment lookup failed: ${detail}`, { extensions: { code: 'BAD_GATEWAY' } });
  }
  return toPaymentSummary(json);
}

/**
 * Whether a webhook body was signed by Razorpay: HMAC_SHA256(raw body, webhook
 * secret) as hex in `x-razorpay-signature`. Checked against every configured
 * secret (one per Razorpay account), in constant time.
 */
export function verifyRazorpayWebhookSignature(rawBody: Buffer, signature: string, secrets: readonly string[]): boolean {
  const given = Buffer.from(signature || '');
  if (given.length === 0) return false;
  return secrets.some((secret) => {
    if (!secret) return false;
    const expected = Buffer.from(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
  });
}

/** Every webhook secret saved on an active Razorpay account, plus the default one. */
export async function razorpayWebhookSecrets(): Promise<string[]> {
  const [fallback, entries] = await Promise.all([
    getRuntimeEnvValue('RAZORPAY_WEBHOOK_SECRET'),
    EnvEntryModel.find({ category: 'RAZORPAY', is_active: true }).select('config').lean(),
  ]);
  const fromEntries = entries.map((entry) => text((entry?.config as Record<string, unknown> | undefined)?.webhook_secret));
  return Array.from(new Set([fallback, ...fromEntries].map((s) => s.trim()).filter(Boolean)));
}

/** True when Razorpay says this order has a captured (money-taken) payment. */
export async function findCapturedPaymentForOrder(
  orderId: string,
  account?: RazorpayAccount
): Promise<{ id: string; amount: number } | null> {
  const payments = await fetchRazorpayOrderPayments(orderId, account);
  // `authorized` is money held, not taken — only `captured` means the buyer
  // has actually been charged and therefore owes us a booking.
  const captured = payments.find((payment) => payment.status === 'captured');
  if (!captured) return null;
  return { id: captured.id, amount: captured.amount };
}

/** One refund as Razorpay reports it. `status` is pending | processed | failed. */
export interface RazorpayRefund {
  id: string;
  status: string;
  amount: number;
  receipt: string;
}

/** Razorpay's refund JSON, as far as we read it. */
interface RefundJson {
  id?: string;
  status?: string;
  amount?: number;
  receipt?: string;
  items?: RefundJson[];
  error?: { description?: string };
}

const toRefund = (item: RefundJson): RazorpayRefund => ({
  id: String(item?.id ?? ''),
  status: String(item?.status ?? ''),
  amount: Number(item?.amount ?? 0),
  receipt: String(item?.receipt ?? ''),
});

const readRefundJson = async (res: Response): Promise<RefundJson> =>
  ((await res.json().catch(() => ({}))) ?? {}) as RefundJson;

/**
 * Send money back on a captured payment — all of it or `amountPaise` of it.
 *
 * Razorpay has no idempotency key on this call, so the CALLER must make it
 * safe: stamp that a refund was attempted before calling, and on a retry look
 * the refund up by `receipt` ({@link listRazorpayRefunds}) before sending again.
 */
export async function createRazorpayRefund(args: {
  paymentId: string;
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
  account?: string | RazorpayKeys | null;
}): Promise<RazorpayRefund> {
  const { keyId, keySecret } = await getRazorpayKeys(args.account);
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await outboundFetch('Razorpay', `${RAZORPAY_API}/payments/${encodeURIComponent(args.paymentId)}/refund`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: args.amountPaise,
      speed: 'normal',
      receipt: args.receipt,
      notes: args.notes ?? {},
    }),
  });
  const json = await readRefundJson(res);
  if (!res.ok || !json.id) {
    const detail = json.error?.description || `HTTP ${res.status}`;
    throw new GraphQLError(`Razorpay refund failed: ${detail}`, { extensions: { code: 'BAD_GATEWAY' } });
  }
  return toRefund(json);
}

/** Every refund already made on a payment — how a retry finds one it sent but never heard back about. */
export async function listRazorpayRefunds(paymentId: string, account: RazorpayAccount = null): Promise<RazorpayRefund[]> {
  const { keyId, keySecret } = await getRazorpayKeys(account);
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await outboundFetch('Razorpay', `${RAZORPAY_API}/payments/${encodeURIComponent(paymentId)}/refunds`, {
    headers: { Authorization: auth },
  });
  const json = await readRefundJson(res);
  if (!res.ok) {
    const detail = json.error?.description || `HTTP ${res.status}`;
    throw new GraphQLError(`Razorpay refund lookup failed: ${detail}`, { extensions: { code: 'BAD_GATEWAY' } });
  }
  return (Array.isArray(json.items) ? json.items : []).map(toRefund);
}

/** Verify a checkout signature: HMAC_SHA256(`order_id|payment_id`, key_secret). */
export async function verifyRazorpaySignature(args: {
  orderId: string;
  paymentId: string;
  signature: string;
  account?: RazorpayAccount;
}): Promise<boolean> {
  const { keySecret } = await getRazorpayKeys(args.account);
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${args.orderId}|${args.paymentId}`)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(args.signature || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
