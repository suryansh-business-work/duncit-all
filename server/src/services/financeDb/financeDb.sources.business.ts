import { plain } from './financeDb.sources.money';
import { ID, STAMPS, inPaise, inside, same, when, type CopySource, type CopyTable, type Made } from './financeDb.table';

const EXPENSE_FIELDS: CopyTable['columns'] = {
  ...same('time', 'date'),
  ...same('text', 'category', 'description', 'payment_method', 'reference'),
  ...inPaise('amount'),
  ...STAMPS,
};
const BILL = same('text', 'bill_number', 'bill_url');

const EXPENSES: CopySource = {
  collection: 'expenses',
  tables: [
    {
      name: 'finance.expense',
      key: ['id'],
      parent: 'id',
      columns: {
        ...ID,
        expense_no: ['text', 'expense_id'],
        ...EXPENSE_FIELDS,
        ...same('text', 'vendor_name', 'attachment_url', 'related_from_type', 'related_from_name', 'paid_by'),
        ...same('id', 'related_from_id', 'created_by', 'updated_by'),
        ...same('text', 'compensation_status', 'compensation_method', 'compensation_reference'),
        ...inPaise('compensated_amount'),
        ...same('time', 'compensation_date'),
      },
    },
    {
      name: 'finance.expense_refund',
      key: ['expense_id', 'refund_id'],
      parent: 'expense_id',
      rows: ({ _id, refunds }) => (refunds ?? []).map((refund) => ({ ...refund, _id })),
      columns: { expense_id: ['id', '_id'], ...same('text', 'refund_id', 'note'), ...inPaise('amount'), ...same('time', 'date', 'created_at') },
    },
  ],
};

/** Which shop sold it. The pet store and the products sold with a pod are separate shops. */
const shop = (name: 'PET_STORE' | 'POD_SHOP') => (): Made => ({ shop: name, status: 'PROCESSED' });

const ORDER_REFUND: Pick<CopyTable, 'name' | 'key' | 'parent'> = { name: 'finance.order_refund', key: ['id'], parent: 'id' };
/** A refund kept inside its order or its return. */
const REFUND_INSIDE: CopyTable['columns'] = {
  ...ID,
  ...same('text', 'order_no'),
  ...same('id', 'payment_id'),
  status: ['text', 'refund.status'],
  amount_paise: ['paise', 'refund.amount'],
  coins: ['whole', 'refund.coins'],
  razorpay_refund_id: ['text', 'refund.razorpay_refund_id'],
  error: ['text', 'refund.error'],
  initiated_by: ['text', 'refund.initiated_by'],
  finance_recorded: ['flag', 'refund.finance_recorded'],
  attempted_at: ['time', 'refund.attempted_at'],
  refunded_at: ['time', 'refund.refunded_at'],
};
const hasRefund = when((record) => record.refund?.status);

const ORDERS: CopySource = {
  collection: 'productorders',
  tables: [
    {
      name: 'finance.order_payment',
      key: ['id'],
      parent: 'id',
      columns: {
        ...ID,
        ...same('text', 'order_no', 'buyer_name', 'payment_method', 'fulfilment_method', 'fulfilment_status'),
        shop: ['text', 'channel'],
        payment_no: ['text', 'payment_ref'],
        ...same('id', 'buyer_id', 'pod_id', 'payment_id'),
        ...inPaise('items_total', 'shipping_charge', 'discount_total', 'round_off', 'total', 'cod_amount'),
        ...same('number', 'coins_share'),
        ...same('text', 'cancel_reason', 'cancelled_by'),
        refund_owed_as: ['text', 'cancel_due.refund_mode'],
        refund_owed_since: ['time', 'cancel_due.at'],
        ...same('time', 'cod_collected_at', 'delivered_at', 'cancelled_at'),
        ...STAMPS,
      },
    },
    { ...ORDER_REFUND, rows: hasRefund, columns: { ...REFUND_INSIDE, shop: ['text', 'channel'], order_id: ['id', '_id'], reason: ['text', 'cancel_reason'] } },
  ],
};

const POD_SHOP_RETURNS: CopySource = {
  collection: 'podshopreturns',
  tables: [
    {
      ...ORDER_REFUND,
      rows: hasRefund,
      made: shop('POD_SHOP'),
      columns: { ...REFUND_INSIDE, shop: ['text', 'made.shop'], ...same('id', 'order_id'), ...same('text', 'return_no', 'reason') },
    },
  ],
};

const STORE_RETURNS: CopySource = {
  collection: 'storereturns',
  tables: [
    {
      ...ORDER_REFUND,
      rows: when((record) => record.refunded_at),
      made: shop('PET_STORE'),
      columns: {
        ...ID,
        ...same('id', 'order_id', 'payment_id'),
        ...same('text', 'order_no', 'return_no', 'reason'),
        shop: ['text', 'made.shop'],
        status: ['text', 'made.status'],
        amount_paise: ['paise', 'refund_amount'],
        refund_mode: ['text', 'refund_mode'],
        ...same('time', 'refunded_at'),
      },
    },
  ],
};

/** The expenses, and the money side of what else Duncit sells. */
const SALES: readonly CopySource[] = [
  EXPENSES,
  plain('podexpenses', 'finance.pod_expense', { expense_no: ['text', 'expense_id'], ...EXPENSE_FIELDS, ...BILL, ...same('id', 'pod_id', 'created_by'), ...same('text', 'vendor_name') }),
  plain('employeeexpenses', 'finance.employee_expense', {
    claim_no: ['text', 'claim_id'],
    ...EXPENSE_FIELDS,
    ...BILL,
    ...same('id', 'employee_id', 'reviewed_by'),
    ...same('text', 'merchant', 'status', 'review_note'),
    ...same('time', 'reviewed_at'),
  }),
  plain('backoutrequests', 'finance.backout_refund', {
    ...same('text', 'backout_no', 'status'),
    ...same('id', 'pod_id', 'user_id', 'member_id', 'payment_id', 'replacement_user_id'),
    ...same('whole', 'attempt_no', 'seats', 'seats_before', 'coins_paid', 'coins_refunded', 'coins_earned_share', 'coins_to_revoke', 'coins_revoked'),
    ...same('number', 'deduction_pct'),
    ...inPaise('payment_amount', 'refund_amount'),
    ...same('time', 'refund_due_at', 'refund_due_alerted_at', 'cash_refund_processed_at', 'coins_refund_processed_at', 'earn_revoke_processed_at', 'refund_processed_at'),
    ...STAMPS,
  }),
  ORDERS,
  STORE_RETURNS,
  POD_SHOP_RETURNS,
  plain('rentalbookings', 'finance.rental_charge', {
    payment_id: ['id', 'payment_doc_id'],
    payment_no: ['text', 'payment_ref'],
    ...same('id', 'pod_id', 'venue_id', 'user_id', 'item_id', 'refunded_by', 'marked_by', 'gateway_refund_id'),
    ...same('text', 'name', 'unit', 'status', 'refund_status', 'refund_ref', 'release_id', 'deposit_policy', 'refund_gateway_status', 'refund_review_reason', 'damage_note'),
    ...same('number', 'units', 'commission_pct'),
    ...same('whole', 'quantity'),
    ...inPaise('rate', 'rent_amount', 'deposit_amount', 'commission_amount', 'venue_amount', 'damage_claim', 'refund_due', 'deposit_at_venue', 'refunded_amount'),
    ...same('flag', 'auto_released'),
    ...same('time', 'refunded_at', 'marked_at'),
    ...STAMPS,
  }),
  plain('venueplanpurchases', 'finance.plan_purchase', {
    ...same('id', 'venue_id'),
    ...same('text', 'plan', 'method', 'status', 'razorpay_order_id', 'razorpay_payment_id', 'reference', 'note', 'bought_by_id', 'recorded_by_id'),
    // Plans count in paise already.
    ...same('whole', 'price_paise', 'credit_paise', 'gst_paise', 'total_paise'),
    ...same('number', 'gst_pct'),
    ...same('time', 'paid_at', 'applied_at', 'starts_at', 'ends_at', 'checked_at'),
    ...STAMPS,
  }),
  plain('venueplanholdings', 'finance.plan_holding', {
    ...same('id', 'venue_id'),
    ...same('text', 'plan', 'requested_plan'),
    ...same('whole', 'value_paise', 'version'),
    ...same('list', 'applied_purchase_ids'),
    ...same('time', 'starts_at', 'ends_at'),
    ...STAMPS,
  }),
  plain('commissionofferusages', 'finance.commission_waiver', {
    ...same('id', 'offer_id', 'member_id', 'user_id', 'venue_id', 'pod_id'),
    ...same('text', 'kind', 'pod_title', 'status', 'release_reason'),
    ...same('number', 'discount_pct'),
    ...same('list', 'components'),
    ...same('flag', 'live'),
    ...inPaise('pod_revenue', 'host_receives', 'venue_receives', 'waived_platform_fee', 'waived_host_commission', 'waived_venue_commission', 'waived_club_admin', 'waived_duncit'),
    ...same('time', 'reserved_at', 'settled_at', 'released_at'),
    ...STAMPS,
  }),
];

const PAISE_TOTALS = ['gross_paise', 'deductions_paise', 'net_paise', 'employer_paise'];

/**
 * Salaries. They are in `restricted`: who may read them is decided by the HR
 * portal's own permissions, which the web view and the finance tools do not know.
 */
const PAYROLL: readonly CopySource[] = [
  plain('hr_payroll_runs', 'restricted.payroll_run', {
    ...same('text', 'month', 'status', 'scheduled_pay_date', 'pay_on', 'source'),
    employees: ['whole', 'totals.employees'],
    held: ['whole', 'totals.held'],
    ...Object.fromEntries(PAISE_TOTALS.map((field) => [field, ['whole', `totals.${field}`] as const])),
    ...same('time', 'computed_at'),
    ...inside('json', 'approved', 'by'),
    ...inside('time', 'approved', 'at'),
    ...inside('json', 'released', 'by'),
    ...inside('time', 'released', 'at'),
    ...same('flag', 'live'),
    ...same('whole', 'revision'),
    ...STAMPS,
  }),
  plain('hr_payroll_lines', 'restricted.payroll_line', {
    ...same('id', 'run_id', 'employee_id', 'user_id', 'compensation_id'),
    ...same('text', 'month', 'line_ref', 'currency'),
    ...inside('text', 'employee', 'name', 'code', 'job_title', 'department'),
    ...same('number', 'days_in_month', 'payable_days', 'lop_days'),
    ...same('whole', ...PAISE_TOTALS),
    ...same('json', 'earnings', 'variable', 'deductions', 'employer', 'adjustments', 'hold'),
    ...same('list', 'issues'),
    // The account number stays sealed, exactly as HR sealed it.
    ...inside('text', 'bank', 'account_holder_name', 'account_number_sealed', 'account_last4', 'ifsc', 'bank_name'),
    ...inside('text', 'payout', 'status', 'razorpay_payout_id', 'utr', 'failure_reason', 'idempotency_key'),
    ...inside('whole', 'payout', 'attempt'),
    ...inside('time', 'payout', 'initiated_at', 'completed_at'),
    ...same('flag', 'published'),
    ...STAMPS,
  }),
  plain('hr_payroll_variable_claims', 'restricted.payroll_claim', { ...same('id', 'target_id', 'run_id', 'line_id', 'employee_id'), ...same('time', 'created_at') }),
  plain('hr_payroll_events', 'restricted.payroll_event', {
    ...same('id', 'run_id', 'line_id'),
    ...same('text', 'action', 'note'),
    ...same('json', 'actor', 'detail'),
    ...same('time', 'created_at'),
  }),
];

export const BUSINESS_SOURCES: readonly CopySource[] = [...SALES, ...PAYROLL];
