import { balanceTable, COINS, COIN_LOT, GIFT_CARD, ledgerTables, WALLET } from './financeDb.ledger';
import { ID, STAMPS, inPaise, same, type CopySource, type CopyTable, type Made, type MongoRecord } from './financeDb.table';

/** The last four characters, enough to recognise a card or an account. The whole of it is in `restricted`. */
const last4 = (value: unknown): string | null => (value ? String(value).slice(-4) : null);
const withLast4 = (field: string) => (record: MongoRecord): Made => ({ last4: last4(record[field]) });

/** What only the owner of a record may see: how to reach them, where their money goes, what opens their card. */
const PRIVATE: CopyTable = {
  name: 'restricted.private_detail',
  key: ['id'],
  parent: 'id',
  columns: {
    ...ID,
    ...same('text', 'message', 'account_holder_name', 'account_number', 'ifsc_code', 'upi_id', 'code', 'passcode'),
    ...same('text', 'beneficiary_email', 'recipient_email', 'recipient_phone', 'buyer_email', 'buyer_phone'),
    ...same('json', 'shipping_address'),
  },
};

/** Every try to send the money. Razorpay's id of an earlier try is all that was kept of it. */
const payoutAttempts = (kind: 'WITHDRAWAL' | 'SEND_MONEY'): CopyTable => ({
  name: 'finance.payout_attempt',
  key: ['subject_id', 'position'],
  parent: 'subject_id',
  rows: ({ _id, payout }) => {
    if (!payout) return [];
    const earlier = (payout.previous_payout_ids ?? []).map((razorpay_payout_id) => ({ razorpay_payout_id, status: 'REPLACED' }));
    return [...earlier, payout].map((attempt, position) => ({ ...attempt, _id, position, kind }));
  },
  columns: {
    subject_id: ['id', '_id'],
    ...same('whole', 'position', 'attempt'),
    subject_kind: ['text', 'kind'],
    ...same('text', 'status', 'razorpay_contact_id', 'razorpay_fund_account_id', 'razorpay_payout_id', 'utr', 'failure_reason', 'idempotency_key'),
    ...same('id', 'initiated_by'),
    ...same('time', 'initiated_at', 'completed_at'),
  },
});

/** One table with one row per record, which is most of them. */
export const plain = (collection: string, name: string, columns: CopyTable['columns']): CopySource => ({
  collection,
  tables: [{ name, key: ['id'], parent: 'id', columns: { ...ID, ...columns } }],
});

const WITHDRAWALS: CopySource = {
  collection: 'walletwithdrawals',
  tables: [
    {
      name: 'finance.withdrawal',
      key: ['id'],
      parent: 'id',
      made: withLast4('account_number'),
      columns: {
        ...ID,
        withdrawal_no: ['text', 'withdrawal_id'],
        ...same('id', 'user_id', 'reviewed_by'),
        ...same('text', 'beneficiary_name', 'withdrawer_role', 'status', 'approval_status', 'payout_method'),
        account_last4: ['text', 'made.last4'],
        ...inPaise('amount', 'requested_amount', 'approved_amount'),
        ...same('text', 'reject_reason', 'decision_reason', 'reviewed_by_name'),
        ...same('time', 'scheduled_for', 'requested_at', 'reviewed_at', 'paid_at'),
        ...STAMPS,
      },
    },
    {
      name: 'finance.withdrawal_allocation',
      key: ['withdrawal_id', 'position'],
      parent: 'withdrawal_id',
      rows: ({ _id, allocations }) => (allocations ?? []).map((allocation, position) => ({ ...allocation, _id, position })),
      columns: {
        withdrawal_id: ['id', '_id'],
        ...same('whole', 'position'),
        ...same('id', 'pod_id'),
        ...same('text', 'pod_title', 'release_id', 'kind'),
        ...inPaise('amount'),
      },
    },
    payoutAttempts('WITHDRAWAL'),
    PRIVATE,
  ],
};

const TRANSFERS: CopySource = {
  collection: 'sendmoneytransfers',
  tables: [
    {
      name: 'finance.money_transfer',
      key: ['id'],
      parent: 'id',
      made: withLast4('account_number'),
      columns: {
        ...ID,
        transfer_no: ['text', 'transfer_id'],
        ...same('text', 'request_id', 'recipient_name', 'category', 'reason', 'notes', 'supporting_reference', 'supporting_url'),
        ...same('id', 'recipient_user_id', 'initiated_by', 'approved_by'),
        ...inPaise('amount'),
        ...same('text', 'payout_method', 'account_source', 'initiated_by_name', 'approved_by_name'),
        account_last4: ['text', 'made.last4'],
        payout_status: ['text', 'payout.status'],
        ...STAMPS,
      },
    },
    payoutAttempts('SEND_MONEY'),
    PRIVATE,
  ],
};

const GIFT_CARDS: CopySource = {
  collection: 'giftcards',
  tables: [
    {
      name: 'finance.gift_card',
      key: ['id'],
      parent: 'id',
      made: withLast4('code'),
      columns: {
        ...ID,
        code_last4: ['text', 'made.last4'],
        ...same('id', 'purchaser_user_id', 'redeemed_by_user_id', 'scope_category_id', 'design_id', 'order_id'),
        ...same('text', 'recipient_name', 'scope_type', 'scope_name', 'design_name', 'status', 'payment_id'),
        ...same('whole', 'line_index'),
        ...inPaise('initial_amount', 'balance'),
        ...same('time', 'redeemed_at', 'expires_at'),
        ...STAMPS,
      },
    },
    balanceTable(GIFT_CARD, '_id'),
    PRIVATE,
  ],
};

const GIFT_CARD_ORDERS: CopySource = {
  collection: 'giftcardorders',
  tables: [
    {
      name: 'finance.gift_card_order',
      key: ['id'],
      parent: 'id',
      columns: {
        ...ID,
        ...same('text', 'order_no', 'buyer_name', 'recipient_name', 'delivery_mode', 'design_name', 'payment_status', 'fulfilment_status', 'last_error'),
        payment_no: ['text', 'payment_id'],
        payment_id: ['id', 'payment_doc_id'],
        ...same('id', 'user_id', 'design_id', 'physical_batch_id'),
        ...same('whole', 'quantity'),
        ...inPaise('amount', 'cards_value', 'shipping_fee', 'total'),
        ...same('list', 'gift_card_ids'),
        ...same('flag', 'stock_consumed', 'stock_short'),
        ...same('json', 'shipment', 'tracking_events'),
        ...same('time', 'paid_at', 'emailed_at', 'printed_at', 'delivered_at'),
        ...STAMPS,
      },
    },
    PRIVATE,
  ],
};

const PHYSICAL_CARDS: CopySource = {
  collection: 'physicalgiftcards',
  tables: [
    {
      name: 'finance.physical_gift_card',
      key: ['id'],
      parent: 'id',
      made: withLast4('card_number'),
      columns: {
        ...ID,
        card_last4: ['text', 'made.last4'],
        ...same('whole', 'coins'),
        ...same('text', 'status', 'void_reason'),
        ...same('id', 'batch_id', 'assigned_user_id', 'redeemed_by_user_id', 'created_by', 'voided_by'),
        ...same('time', 'redeemed_at', 'expires_at', 'voided_at'),
        ...STAMPS,
      },
    },
    {
      ...PRIVATE,
      columns: { ...ID, code: ['text', 'card_number'], ...same('text', 'passcode') },
    },
  ],
};

const PHYSICAL_CARD_EVENTS: CopySource = {
  collection: 'physicalgiftcardevents',
  tables: [
    {
      name: 'finance.physical_gift_card_event',
      key: ['id'],
      parent: 'id',
      made: withLast4('card_number'),
      columns: {
        ...ID,
        ...same('id', 'card_id', 'batch_id', 'actor_user_id'),
        card_last4: ['text', 'made.last4'],
        ...same('text', 'type', 'note'),
        ...same('whole', 'coins'),
        ...same('time', 'created_at'),
      },
    },
  ],
};

/** Balances and how money leaves Duncit. */
export const MONEY_SOURCES: readonly CopySource[] = [
  { collection: 'wallets', tables: [balanceTable(WALLET, 'user_id')] },
  { collection: 'wallettransactions', tables: ledgerTables(WALLET) },
  { collection: 'coinbalances', tables: [balanceTable(COINS, 'user_id')] },
  { collection: 'cointransactions', tables: [...ledgerTables(COINS), COIN_LOT] },
  GIFT_CARDS,
  { collection: 'giftcardtransactions', tables: ledgerTables(GIFT_CARD) },
  GIFT_CARD_ORDERS,
  PHYSICAL_CARDS,
  plain('physicalgiftcardbatches', 'finance.physical_gift_card_batch', {
    ...same('text', 'label'),
    ...same('whole', 'coins', 'quantity'),
    ...same('flag', 'assigned'),
    ...same('id', 'created_by', 'order_id'),
    ...same('time', 'expires_at'),
    ...STAMPS,
  }),
  PHYSICAL_CARD_EVENTS,
  WITHDRAWALS,
  TRANSFERS,
  plain('payoutevents', 'finance.payout_event', {
    ...same('text', 'subject_kind', 'subject_id', 'action', 'user_name', 'reason', 'actor_name', 'actor_role', 'payment_status', 'razorpay_payout_id', 'utr', 'dedupe_key'),
    ...same('id', 'user_id', 'actor_id'),
    ...inPaise('requested_amount', 'approved_amount'),
    ...same('time', 'created_at'),
  }),
  plain('bankcheckattempts', 'finance.bank_check', {
    ...same('id', 'user_id', 'record_id', 'initiated_by'),
    ...same('text', 'source', 'record_label', 'account_holder_name', 'registered_name', 'payout_method', 'destination_last4', 'state', 'verdict', 'account_status'),
    ...same('text', 'failure_reason', 'razorpay_contact_id', 'razorpay_fund_account_id', 'razorpay_validation_id'),
    ...same('time', 'completed_at'),
    ...STAMPS,
  }),
  // Only the invoice numbers: the rest of the settings stays in MongoDB.
  plain('financesettings', 'finance.invoice_series', {
    prefix: ['text', 'invoice_prefix'],
    last_number: ['whole', 'invoice_counter'],
    ...same('time', 'updated_at'),
  }),
];
