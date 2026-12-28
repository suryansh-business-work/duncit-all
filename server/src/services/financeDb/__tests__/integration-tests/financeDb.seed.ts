import mongoose, { Types } from 'mongoose';
import type { FinancePostgres } from '@test/finance-postgres';

type Fields = Record<string, unknown>;
let seq = 0;

const add = async (collection: string, fields: Fields): Promise<string> => {
  const { insertedId } = await mongoose.connection.collection(collection).insertOne(fields as never);
  return String(insertedId);
};

/** A pod booking of ₹499.99 that Razorpay took, as checkout leaves it. */
export function seedPayment({ metadata, ...over }: Fields & { metadata?: Fields } = {}): Promise<string> {
  seq += 1;
  return add('payments', {
    payment_id: `DPAY-${seq}`,
    invoice_no: `INV-${seq}`,
    user_id: new Types.ObjectId(),
    user_name: 'Asha',
    user_email: 'asha@x.com',
    user_phone: '9000000000',
    billing: { name: 'Asha', line1: '12 Park Road', city: 'Lucknow' },
    target_type: 'POD',
    pod_id: new Types.ObjectId(),
    description: 'Dog walk',
    subtotal: 484.75,
    gst_pct: 5,
    gst_amount: 15.24,
    total: 499.99,
    coupon_discount: 0,
    coins_redeemed: 0,
    status: 'SUCCESS',
    gateway: 'RAZORPAY',
    paid_at: new Date('2026-12-01T10:00:00Z'),
    created_at: new Date('2026-12-01T09:59:00Z'),
    updated_at: new Date('2026-12-01T10:00:00Z'),
    metadata: { razorpay_order_id: `order_${seq}`, razorpay_payment_id: `pay_${seq}`, ...metadata },
    steps: [
      { key: 'TICKET', status: 'DONE', detail: '', refs: ['T-1'], at: new Date('2026-12-01T10:00:01Z') },
      { key: 'RECEIPT_EMAIL', status: 'FAILED', detail: 'Mailbox full', refs: [], at: new Date('2026-12-01T10:00:02Z') },
    ],
    ...over,
  });
}

export const seedEvent = (payment: string, over: Fields = {}): Promise<string> =>
  add('paymentevents', {
    payment_doc_id: new Types.ObjectId(payment),
    type: 'CAPTURED',
    source: 'WEBHOOK',
    data: { message: 'Money arrived', amount_paise: 49_999 },
    created_at: new Date('2026-12-01T10:00:00Z'),
    ...over,
  });

export const seedCase = (payment: string, over: Fields = {}): Promise<string> =>
  add('failedpaymentcases', {
    payment_doc_id: new Types.ObjectId(payment),
    amount: 499.99,
    user_phone: '9000000000',
    latest_error: { code: 'BAD_REQUEST_ERROR', description: 'Bank declined' },
    resolution: { state: 'OPEN' },
    refund: { status: '', amount_paise: 0 },
    created_at: new Date('2026-12-02T10:00:00Z'),
    ...over,
  });

/** Empty every table, as if nothing had been copied yet. What was migrated stays. */
export async function wipe(ask: FinancePostgres['ask']): Promise<void> {
  const [{ tables }] = await ask(
    `SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') AS tables FROM pg_tables WHERE schemaname IN ('finance', 'restricted') AND tablename <> 'schema_migration'`
  );
  await ask(`TRUNCATE ${tables}`);
}
