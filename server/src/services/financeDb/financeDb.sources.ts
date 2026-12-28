import { paymentSourceOf } from '@modules/finance/payment/payment.source';
import type { Column } from './financeDb.columns';

/** What the row makers below look at; every other field is read by its path. */
export interface MongoRecord {
  [field: string]: unknown;
  _id?: unknown;
  status?: string;
  target_type?: string | null;
  metadata?: { [field: string]: unknown; store?: { channel?: string | null } | null } | null;
  steps?: readonly object[] | null;
  refund?: { status?: string } | null;
}

export interface CopyTable {
  /** With its schema: `finance.payment`. */
  name: string;
  /** Its primary key. */
  key: readonly string[];
  /** The column holding the id of the MongoDB record a row came from. */
  parent: string;
  columns: Readonly<Record<string, Column>>;
  /** The rows one record makes, when that is not exactly itself. */
  rows?: (record: MongoRecord) => MongoRecord[];
}

/** One MongoDB collection and the tables its records become. */
export interface CopySource {
  collection: string;
  tables: readonly CopyTable[];
}

/** One row, only when the record has what the table is about. */
const when = (has: (record: MongoRecord) => unknown) => (record: MongoRecord) => (has(record) ? [record] : []);

const PAID = new Set(['SUCCESS', 'REFUNDED']);

/** What was worked out here, beside what the record says itself. A ticket discount was kept on the payment first, in its metadata later. */
const paymentRow = (payment: MongoRecord): MongoRecord[] => [
  {
    ...payment,
    sold_by: paymentSourceOf(payment),
    ticket_discount: payment.ticket_discount_amount ?? payment.metadata?.ticket_discount_amount,
    ticket_discount_rate: payment.ticket_discount_pct ?? payment.metadata?.ticket_discount_pct,
  },
];

const PAYMENT: CopyTable['columns'] = {
  id: ['id', '_id'],
  payment_no: ['text', 'payment_id'],
  invoice_no: ['text', 'invoice_no'],
  status: ['text', 'status'],
  sold_by: ['text', 'sold_by'],
  target_type: ['text', 'target_type'],
  description: ['text', 'description'],
  user_id: ['id', 'user_id'],
  user_name: ['text', 'user_name'],
  pod_id: ['id', 'pod_id'],
  seats: ['whole', 'metadata.seats'],
  subtotal_paise: ['paise', 'subtotal'],
  platform_fee_pct: ['number', 'platform_fee_pct'],
  platform_fee_paise: ['paise', 'platform_fee_amount'],
  gst_pct: ['number', 'gst_pct'],
  gst_paise: ['paise', 'gst_amount'],
  round_off_paise: ['paise', 'round_off'],
  total_paise: ['paise', 'total'],
  currency_symbol: ['text', 'currency_symbol'],
  ticket_paise: ['paise', 'metadata.ticket_amount'],
  ticket_gross_paise: ['paise', 'metadata.ticket_gross'],
  ticket_discount_paise: ['paise', 'ticket_discount'],
  ticket_discount_pct: ['number', 'ticket_discount_rate'],
  products_paise: ['paise', 'metadata.product_cost_total'],
  shipping_paise: ['paise', 'metadata.shipping.total'],
  rental_paise: ['paise', 'metadata.rental_total'],
  rental_rent_paise: ['paise', 'metadata.rental_rent_total'],
  rental_deposit_paise: ['paise', 'metadata.rental_deposit_total'],
  original_total_paise: ['paise', 'metadata.original_total'],
  coupon_discount_paise: ['paise', 'coupon_discount'],
  smart_incentive_paise: ['paise', 'smart_incentive_amount'],
  smart_incentive_pct: ['number', 'smart_incentive_pct'],
  coins_redeemed: ['number', 'coins_redeemed'],
  coins_earned: ['number', 'coins_earned'],
  gateway: ['text', 'gateway'],
  gateway_ref: ['text', 'gateway_ref'],
  razorpay_order_id: ['text', 'metadata.razorpay_order_id'],
  checkout_source: ['text', 'metadata.source'],
  checkout_url: ['text', 'checkout_url'],
  fulfilment_method: ['text', 'metadata.fulfilment_method'],
  store_channel: ['text', 'metadata.store.channel'],
  store_payment_method: ['text', 'metadata.store.payment_method'],
  checkout_group_id: ['text', 'metadata.checkout_group.id'],
  checkout_group_index: ['whole', 'metadata.checkout_group.index'],
  checkout_group_size: ['whole', 'metadata.checkout_group.size'],
  checkout_group_primary: ['flag', 'metadata.checkout_group.primary'],
  finalize_state: ['text', 'finalize_state'],
  finalize_attempts: ['whole', 'finalize_attempts'],
  finalize_error: ['text', 'finalize_error'],
  finalized_at: ['time', 'finalized_at'],
  side_effect_attempts: ['whole', 'side_effect_attempts'],
  side_effects_lease_at: ['time', 'side_effects_lease_at'],
  reconcile_checked_at: ['time', 'reconcile_checked_at'],
  reconciled_at: ['time', 'metadata.reconciled_at'],
  needs_refund: ['flag', 'needs_refund'],
  refund_case_id: ['id', 'metadata.failed_payment_refund_case'],
  created_by: ['id', 'created_by'],
  updated_by: ['id', 'updated_by'],
  paid_at: ['time', 'paid_at'],
  created_at: ['time', 'created_at'],
  updated_at: ['time', 'updated_at'],
};

const PAYMENTS: CopySource = {
  collection: 'payments',
  tables: [
    {
      name: 'finance.payment',
      key: ['id'],
      parent: 'id',
      columns: PAYMENT,
      rows: paymentRow,
    },
    {
      name: 'finance.payment_capture',
      key: ['payment_id'],
      parent: 'payment_id',
      rows: when((payment) => payment.metadata?.razorpay_payment_id),
      columns: {
        payment_id: ['id', '_id'],
        razorpay_payment_id: ['text', 'metadata.razorpay_payment_id'],
        razorpay_account: ['text', 'metadata.razorpay_account'],
        amount_paise: ['paise', 'total'],
        captured_at: ['time', 'paid_at'],
      },
    },
    {
      name: 'finance.payment_step',
      key: ['payment_id', 'key'],
      parent: 'payment_id',
      rows: (payment) => (payment.steps ?? []).map((step, position) => ({ ...step, position, payment_id: payment._id })),
      columns: {
        payment_id: ['id', 'payment_id'],
        key: ['text', 'key'],
        position: ['whole', 'position'],
        status: ['text', 'status'],
        detail: ['text', 'detail'],
        refs: ['list', 'refs'],
        at: ['time', 'at'],
      },
    },
    {
      name: 'restricted.payment_billing',
      key: ['payment_id'],
      parent: 'payment_id',
      columns: {
        payment_id: ['id', '_id'],
        user_email: ['text', 'user_email'],
        user_phone: ['text', 'user_phone'],
        legacy_address: ['text', 'billing_address'],
        name: ['text', 'billing.name'],
        email: ['text', 'billing.email'],
        phone: ['text', 'billing.phone'],
        gstin: ['text', 'billing.gstin'],
        line1: ['text', 'billing.line1'],
        line2: ['text', 'billing.line2'],
        landmark: ['text', 'billing.landmark'],
        city: ['text', 'billing.city'],
        state: ['text', 'billing.state'],
        pincode: ['text', 'billing.pincode'],
        country: ['text', 'billing.country'],
      },
    },
    {
      name: 'finance.payment_refund',
      key: ['payment_id'],
      parent: 'payment_id',
      // Refunds from before the running total was kept gave back the whole payment (see payment.refund.service).
      rows: (payment) =>
        payment.metadata?.refunded_at ? [{ ...payment, refunded: payment.metadata.refunded_amount ?? payment.total }] : [],
      columns: {
        payment_id: ['id', '_id'],
        amount_paise: ['paise', 'refunded'],
        cancel_amount_paise: ['paise', 'metadata.cancel_refund_amount'],
        reason: ['text', 'metadata.refund_reason'],
        backout_no: ['text', 'metadata.backout_no'],
        initiated_by: ['text', 'metadata.refund_initiated_by'],
        initiator_id: ['text', 'metadata.refund_initiator_id'],
        gateway_status: ['text', 'metadata.refund_gateway_status'],
        razorpay_refund_ids: ['list', 'metadata.razorpay_refund_ids'],
        refunded_at: ['time', 'metadata.refunded_at'],
      },
    },
    {
      name: 'finance.coupon_redemption',
      key: ['payment_id'],
      parent: 'payment_id',
      rows: (payment) => (payment.coupon_code ? [{ ...payment, paid: PAID.has(String(payment.status)) }] : []),
      columns: {
        payment_id: ['id', '_id'],
        code: ['text', 'coupon_code'],
        user_id: ['id', 'user_id'],
        discount_paise: ['paise', 'coupon_discount'],
        paid: ['flag', 'paid'],
      },
    },
  ],
};

const PAYMENT_EVENTS: CopySource = {
  collection: 'paymentevents',
  tables: [
    {
      name: 'finance.payment_event',
      key: ['id'],
      parent: 'id',
      columns: {
        id: ['id', '_id'],
        payment_id: ['id', 'payment_doc_id'],
        case_id: ['id', 'case_id'],
        type: ['text', 'type'],
        source: ['text', 'source'],
        actor_id: ['text', 'actor.id'],
        actor_name: ['text', 'actor.name'],
        message: ['text', 'data.message'],
        status: ['text', 'data.status'],
        error_code: ['text', 'data.error_code'],
        error_description: ['text', 'data.error_description'],
        reason: ['text', 'data.reason'],
        amount_paise: ['whole', 'data.amount_paise'],
        razorpay_order_id: ['text', 'data.razorpay_order_id'],
        razorpay_payment_id: ['text', 'data.razorpay_payment_id'],
        razorpay_refund_id: ['text', 'data.razorpay_refund_id'],
        dedupe_key: ['text', 'dedupe_key'],
        created_at: ['time', 'created_at'],
      },
    },
  ],
};

const GATEWAY_EVENTS: CopySource = {
  collection: 'razorpaywebhookevents',
  tables: [
    {
      name: 'finance.gateway_event',
      key: ['id'],
      parent: 'id',
      columns: {
        id: ['id', '_id'],
        event_id: ['text', 'event_id'],
        event: ['text', 'event'],
        outcome: ['text', 'outcome'],
        error: ['text', 'error'],
        replays: ['whole', 'replays'],
        status: ['text', 'summary.status'],
        // Razorpay counts in paise already.
        amount_paise: ['whole', 'summary.amount'],
        razorpay_order_id: ['text', 'summary.order_id'],
        razorpay_payment_id: ['text', 'summary.payment_id'],
        razorpay_refund_id: ['text', 'summary.refund_id'],
        error_code: ['text', 'summary.error_code'],
        received_at: ['time', 'received_at'],
        processed_at: ['time', 'processed_at'],
      },
    },
  ],
};

const GATEWAY_REFUNDS: CopySource = {
  collection: 'payment_gateway_refunds',
  tables: [
    {
      name: 'finance.gateway_refund',
      key: ['id'],
      parent: 'id',
      columns: {
        id: ['id', '_id'],
        idempotency_key: ['text', 'idempotency_key'],
        payment_id: ['id', 'payment_doc_id'],
        payment_no: ['text', 'payment_id'],
        pod_id: ['id', 'pod_id'],
        user_id: ['id', 'user_id'],
        source: ['text', 'source'],
        reason: ['text', 'reason'],
        amount_paise: ['whole', 'amount_paise'],
        status: ['text', 'status'],
        razorpay_payment_id: ['text', 'razorpay_payment_id'],
        razorpay_account: ['text', 'razorpay_account'],
        razorpay_refund_id: ['text', 'razorpay_refund_id'],
        razorpay_status: ['text', 'razorpay_status'],
        attempts: ['whole', 'attempts'],
        last_error: ['text', 'last_error'],
        claimed_at: ['time', 'claimed_at'],
        next_attempt_at: ['time', 'next_attempt_at'],
        requested_at: ['time', 'requested_at'],
        processed_at: ['time', 'processed_at'],
        initiated_by: ['text', 'initiated_by'],
        initiator_id: ['text', 'initiator_id'],
        created_at: ['time', 'created_at'],
        updated_at: ['time', 'updated_at'],
      },
    },
  ],
};

const REVERSALS: CopySource = {
  collection: 'paymentreversals',
  tables: [
    {
      name: 'finance.payment_reversal',
      key: ['id'],
      parent: 'id',
      columns: {
        id: ['id', '_id'],
        payment_id: ['id', 'payment_doc_id'],
        payment_no: ['text', 'payment_id'],
        invoice_no: ['text', 'invoice_no'],
        pod_id: ['id', 'pod_id'],
        amount_paise: ['paise', 'amount'],
        reason: ['text', 'reason'],
        reversed_by: ['id', 'reversed_by'],
        payouts: ['json', 'payouts'],
        created_at: ['time', 'created_at'],
      },
    },
  ],
};

const FAILED_PAYMENTS: CopySource = {
  collection: 'failedpaymentcases',
  tables: [
    {
      name: 'finance.failed_payment_case',
      key: ['id'],
      parent: 'id',
      columns: {
        id: ['id', '_id'],
        payment_id: ['id', 'payment_doc_id'],
        payment_no: ['text', 'payment_id'],
        user_id: ['id', 'user_id'],
        user_name: ['text', 'user_name'],
        pod_id: ['id', 'pod_id'],
        pod_title: ['text', 'pod_title'],
        amount_paise: ['paise', 'amount'],
        currency_symbol: ['text', 'currency_symbol'],
        razorpay_order_id: ['text', 'razorpay_order_id'],
        razorpay_payment_id: ['text', 'razorpay_payment_id'],
        attempts: ['whole', 'attempts'],
        retry_shown: ['flag', 'retry_shown'],
        reported_by: ['list', 'sources'],
        error_code: ['text', 'latest_error.code'],
        error_description: ['text', 'latest_error.description'],
        error_reason: ['text', 'latest_error.reason'],
        error_source: ['text', 'latest_error.source'],
        error_step: ['text', 'latest_error.step'],
        error_at: ['time', 'latest_error.at'],
        ticket_no: ['text', 'ticket_no'],
        verification_status: ['text', 'verification.status'],
        verification_confidence: ['number', 'verification.confidence'],
        verification_razorpay_status: ['text', 'verification.razorpay_status'],
        verification_matched_payment: ['text', 'verification.matched_payment_id'],
        verification_notes: ['text', 'verification.notes'],
        verified_at: ['time', 'verification.checked_at'],
        review_decision: ['text', 'review.decision'],
        review_note: ['text', 'review.note'],
        reviewed_by_name: ['text', 'review.by_name'],
        reviewed_at: ['time', 'review.at'],
        resolution_state: ['text', 'resolution.state'],
        resolution_note: ['text', 'resolution.note'],
        resolved_by_name: ['text', 'resolution.by_name'],
        resolved_at: ['time', 'resolution.at'],
        revision: ['whole', 'revision'],
        created_at: ['time', 'created_at'],
        updated_at: ['time', 'updated_at'],
      },
    },
    {
      name: 'finance.case_refund',
      key: ['case_id'],
      parent: 'case_id',
      // Every case carries an empty refund until one is asked for.
      rows: when((kase) => kase.refund?.status),
      columns: {
        case_id: ['id', '_id'],
        payment_id: ['id', 'payment_doc_id'],
        status: ['text', 'refund.status'],
        amount_paise: ['whole', 'refund.amount_paise'],
        razorpay_payment_id: ['text', 'refund.razorpay_payment_id'],
        razorpay_refund_id: ['text', 'refund.razorpay_refund_id'],
        attempts: ['whole', 'refund.attempts'],
        client_request_id: ['text', 'refund.client_request_id'],
        error: ['text', 'refund.error'],
        initiated_by: ['text', 'refund.initiated_by'],
        initiated_by_name: ['text', 'refund.initiated_by_name'],
        finance_recorded: ['flag', 'refund.finance_recorded'],
        claimed_at: ['time', 'refund.claimed_at'],
        attempted_at: ['time', 'refund.attempted_at'],
        refunded_at: ['time', 'refund.refunded_at'],
      },
    },
  ],
};

const RELEASES: CopySource = {
  collection: 'paymentreleases',
  tables: [
    {
      name: 'finance.payment_release',
      key: ['id'],
      parent: 'id',
      columns: {
        id: ['id', '_id'],
        release_no: ['text', 'release_id'],
        batch_id: ['text', 'batch_id'],
        kind: ['text', 'kind'],
        status: ['text', 'status'],
        pod_id: ['id', 'pod_id'],
        pod_title: ['text', 'pod_title'],
        venue_id: ['id', 'venue_id'],
        host_user_id: ['id', 'host_user_id'],
        beneficiary_name: ['text', 'beneficiary_name'],
        amount_requested_paise: ['paise', 'amount_requested'],
        approved_amount_paise: ['paise', 'approved_amount'],
        approval_type: ['text', 'approval_type'],
        approval_reason: ['text', 'approval_reason'],
        shortfall_funding_note: ['text', 'shortfall_funding_note'],
        notes: ['text', 'notes'],
        requested_by: ['id', 'requested_by'],
        requested_at: ['time', 'requested_at'],
        reviewed_by: ['id', 'reviewed_by'],
        reviewed_at: ['time', 'reviewed_at'],
        breakdown: ['json', 'breakdown'],
        created_at: ['time', 'created_at'],
        updated_at: ['time', 'updated_at'],
      },
    },
  ],
};

/** Everything copied to PostgreSQL so far. */
export const COPY_SOURCES: readonly CopySource[] = [
  PAYMENTS,
  PAYMENT_EVENTS,
  GATEWAY_EVENTS,
  GATEWAY_REFUNDS,
  REVERSALS,
  FAILED_PAYMENTS,
  RELEASES,
];
