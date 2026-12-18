import { GraphQLError } from 'graphql';
import { outboundFetch } from '@utils/outboundFetch';
import { getRazorpayKeys, type RazorpayAccount } from './razorpay.gateway';

/**
 * Razorpay QR Codes — beside razorpay.gateway's helpers, the same thin REST
 * style: no SDK, keys passed in (a venue's OWN account for the POS), read fresh
 * every call. Used for a single-use, fixed-amount UPI QR shown at a counter:
 * it closes itself after one payment or at `close_by`.
 *
 * Card, contact and VPA details are never read from a response: nothing
 * downstream needs them and they must never reach a log.
 */
const QR_API = 'https://api.razorpay.com/v1/payments/qr_codes';

export interface RazorpayQrCode {
  id: string;
  /** active | closed */
  status: string;
  image_url: string;
  payment_amount: number;
  /** Unix seconds — what Razorpay actually set, which may differ from what was asked. */
  close_by: number;
  /** on_demand | paid | null */
  close_reason: string;
}

export interface RazorpayQrPayment {
  id: string;
  /** created | authorized | captured | refunded | failed */
  status: string;
  amount: number;
}

interface QrJson {
  id?: unknown;
  status?: unknown;
  image_url?: unknown;
  payment_amount?: unknown;
  close_by?: unknown;
  close_reason?: unknown;
  amount?: unknown;
  items?: QrJson[];
  error?: { description?: string };
}

const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

const authOf = async (account: RazorpayAccount) => {
  const { keyId, keySecret } = await getRazorpayKeys(account);
  return 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
};

const readJson = async (res: Response): Promise<QrJson> => ((await res.json().catch(() => ({}))) ?? {}) as QrJson;

const gatewayError = (what: string, res: Response, json: QrJson): never => {
  throw new GraphQLError(`Razorpay ${what} failed: ${json.error?.description || `HTTP ${res.status}`}`, { extensions: { code: 'BAD_GATEWAY' } });
};

const toQr = (json: QrJson): RazorpayQrCode => ({
  id: text(json.id),
  status: text(json.status),
  image_url: text(json.image_url),
  payment_amount: Number(json.payment_amount ?? 0),
  close_by: Number(json.close_by ?? 0),
  close_reason: text(json.close_reason),
});

/** A single-use UPI QR for exactly `amountPaise`, closing itself at `closeBy` (2 minutes to 2 hours ahead). */
export async function createRazorpayUpiQr(args: {
  amountPaise: number;
  name: string;
  description: string;
  closeBy: Date;
  notes?: Record<string, string>;
  account: RazorpayAccount;
}): Promise<RazorpayQrCode> {
  const res = await outboundFetch('Razorpay', QR_API, {
    method: 'POST',
    headers: { Authorization: await authOf(args.account), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'upi_qr',
      name: args.name.slice(0, 40),
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: args.amountPaise,
      description: args.description.slice(0, 100),
      close_by: Math.floor(args.closeBy.getTime() / 1000),
      notes: args.notes ?? {},
    }),
  });
  const json = await readJson(res);
  if (!res.ok || !json.id) gatewayError('QR code', res, json);
  return toQr(json);
}

/** One QR code as Razorpay holds it now. */
export async function fetchRazorpayQr(qrId: string, account: RazorpayAccount): Promise<RazorpayQrCode> {
  const res = await outboundFetch('Razorpay', `${QR_API}/${encodeURIComponent(qrId)}`, { headers: { Authorization: await authOf(account) } });
  const json = await readJson(res);
  if (!res.ok || !json.id) gatewayError('QR code lookup', res, json);
  return toQr(json);
}

/** The payments made on a QR code — the source of truth for whether the guest paid. */
export async function fetchRazorpayQrPayments(qrId: string, account: RazorpayAccount): Promise<RazorpayQrPayment[]> {
  const res = await outboundFetch('Razorpay', `${QR_API}/${encodeURIComponent(qrId)}/payments`, { headers: { Authorization: await authOf(account) } });
  const json = await readJson(res);
  if (!res.ok) gatewayError('QR payments lookup', res, json);
  return (Array.isArray(json.items) ? json.items : []).map((item) => ({ id: text(item.id), status: text(item.status), amount: Number(item.amount ?? 0) }));
}
