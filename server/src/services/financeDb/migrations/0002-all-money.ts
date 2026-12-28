/**
 * Every other financial record: balances and their ledger, gift cards, payouts,
 * expenses, the money side of orders, rentals and plans, and salaries.
 *
 * As in 0001: rupees are whole paise in `*_paise` columns, ids are MongoDB's, and
 * there are no foreign keys between records that arrive on their own.
 */
export const ALL_MONEY = /* SQL */ `
-- ---------------------------------------------------------------- the accounts of the ledger
CREATE TABLE finance.ledger_account (
  id text PRIMARY KEY,
  owner_type text NOT NULL,
  owner_ref text NOT NULL,
  kind text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('INR', 'COIN')),
  UNIQUE (id, currency)
);
COMMENT ON TABLE finance.ledger_account IS 'Everything that can hold rupees or coins, named owner:whose:what:currency. DUNCIT accounts are the other side of a movement';

-- ---------------------------------------------------------------- balances and every movement of them
CREATE TABLE finance.account_balance (
  id finance.record_id PRIMARY KEY,
  account_id text NOT NULL UNIQUE,
  currency text NOT NULL,
  balance_minor bigint NOT NULL,
  lifetime_earned bigint,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.account_balance IS 'What each wallet, coin account and gift card holds. Rupees are in paise, coins are whole coins';

CREATE TABLE finance.journal_entry (
  id finance.record_id PRIMARY KEY,
  account_id text NOT NULL,
  currency text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT', 'ISSUE', 'REDEEM')),
  event_type text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  balance_after_minor bigint,
  user_id finance.record_id,
  pod_id finance.record_id,
  admin_id finance.record_id,
  reason text,
  release_id text,
  withdrawal_id text,
  payment_id text,
  backout_id text,
  referral_id text,
  gift_card_id text,
  feedback_id text,
  earn_pct numeric,
  spend_paise bigint,
  occurred_at timestamptz NOT NULL
);
COMMENT ON TABLE finance.journal_entry IS 'Every movement of a wallet, of coins and of a gift card, with the balance it left. Rupees are in paise, coins are whole coins';
CREATE INDEX journal_entry_account_id_occurred_at_idx ON finance.journal_entry (account_id, occurred_at);
CREATE INDEX journal_entry_occurred_at_idx ON finance.journal_entry (occurred_at DESC);

CREATE TABLE finance.journal_line (
  entry_id finance.record_id NOT NULL REFERENCES finance.journal_entry (id),
  line_no bigint NOT NULL,
  account_id text NOT NULL,
  currency text NOT NULL,
  amount_minor bigint NOT NULL,
  PRIMARY KEY (entry_id, line_no)
);
COMMENT ON TABLE finance.journal_line IS 'The two sides of each movement. They add up to zero; a plus sign is what the account received';
CREATE INDEX journal_line_account_id_idx ON finance.journal_line (account_id);

CREATE TABLE finance.coin_lot (
  id finance.record_id PRIMARY KEY,
  user_id finance.record_id NOT NULL,
  coins bigint NOT NULL CHECK (coins >= 0),
  remaining bigint CHECK (remaining >= 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz
);
COMMENT ON TABLE finance.coin_lot IS 'Coins that expire: how many of each grant are left';
CREATE INDEX coin_lot_user_id_expires_at_idx ON finance.coin_lot (user_id, expires_at);

-- ---------------------------------------------------------------- gift cards
CREATE TABLE finance.gift_card (
  id finance.record_id PRIMARY KEY,
  code_last4 text,
  purchaser_user_id finance.record_id,
  redeemed_by_user_id finance.record_id,
  scope_category_id finance.record_id,
  design_id finance.record_id,
  order_id finance.record_id,
  recipient_name text,
  scope_type text,
  scope_name text,
  design_name text,
  status text NOT NULL,
  payment_id text,
  line_index bigint,
  initial_amount_paise bigint NOT NULL CHECK (initial_amount_paise >= 0),
  balance_paise bigint NOT NULL CHECK (balance_paise >= 0),
  redeemed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.gift_card IS 'Gift cards sold and what is left on them. The code itself is not shown';
CREATE INDEX gift_card_purchaser_user_id_idx ON finance.gift_card (purchaser_user_id);

CREATE TABLE finance.gift_card_order (
  id finance.record_id PRIMARY KEY,
  order_no text NOT NULL UNIQUE,
  buyer_name text,
  recipient_name text,
  delivery_mode text,
  design_name text,
  payment_status text,
  fulfilment_status text,
  last_error text,
  payment_no text,
  payment_id finance.record_id,
  user_id finance.record_id,
  design_id finance.record_id,
  physical_batch_id finance.record_id,
  quantity bigint,
  amount_paise bigint,
  cards_value_paise bigint,
  shipping_fee_paise bigint,
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  gift_card_ids text[],
  stock_consumed boolean,
  stock_short boolean,
  shipment jsonb,
  tracking_events jsonb,
  paid_at timestamptz,
  emailed_at timestamptz,
  printed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.gift_card_order IS 'Orders for gift cards, with their delivery';
CREATE INDEX gift_card_order_user_id_created_at_idx ON finance.gift_card_order (user_id, created_at DESC);
CREATE INDEX gift_card_order_payment_id_idx ON finance.gift_card_order (payment_id);

CREATE TABLE finance.physical_gift_card (
  id finance.record_id PRIMARY KEY,
  card_last4 text,
  coins bigint NOT NULL CHECK (coins >= 0),
  status text NOT NULL,
  void_reason text,
  batch_id finance.record_id,
  assigned_user_id finance.record_id,
  redeemed_by_user_id finance.record_id,
  created_by finance.record_id,
  voided_by finance.record_id,
  redeemed_at timestamptz,
  expires_at timestamptz,
  voided_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.physical_gift_card IS 'Printed cards. The number and the passcode are not shown';
CREATE INDEX physical_gift_card_batch_id_idx ON finance.physical_gift_card (batch_id);

CREATE TABLE finance.physical_gift_card_batch (
  id finance.record_id PRIMARY KEY,
  label text,
  coins bigint,
  quantity bigint,
  assigned boolean,
  created_by finance.record_id,
  order_id finance.record_id,
  expires_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.physical_gift_card_batch IS 'Cards printed together';

CREATE TABLE finance.physical_gift_card_event (
  id finance.record_id PRIMARY KEY,
  card_id finance.record_id,
  batch_id finance.record_id,
  actor_user_id finance.record_id,
  card_last4 text,
  type text,
  note text,
  coins bigint,
  created_at timestamptz
);
COMMENT ON TABLE finance.physical_gift_card_event IS 'What happened to printed cards, one row per event';
CREATE INDEX physical_gift_card_event_card_id_created_at_idx ON finance.physical_gift_card_event (card_id, created_at);

-- ---------------------------------------------------------------- money that leaves Duncit
CREATE TABLE restricted.private_detail (
  id finance.record_id PRIMARY KEY,
  message text,
  account_holder_name text,
  account_number text,
  ifsc_code text,
  upi_id text,
  code text,
  passcode text,
  beneficiary_email text,
  recipient_email text,
  recipient_phone text,
  buyer_email text,
  buyer_phone text,
  shipping_address jsonb
);
COMMENT ON TABLE restricted.private_detail IS 'Contact details, bank accounts and card secrets of the records in schema finance';

CREATE TABLE finance.withdrawal (
  id finance.record_id PRIMARY KEY,
  withdrawal_no text NOT NULL UNIQUE,
  user_id finance.record_id NOT NULL,
  reviewed_by finance.record_id,
  beneficiary_name text,
  withdrawer_role text,
  status text NOT NULL,
  approval_status text,
  payout_method text,
  account_last4 text,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  requested_amount_paise bigint,
  approved_amount_paise bigint,
  reject_reason text,
  decision_reason text,
  reviewed_by_name text,
  scheduled_for timestamptz,
  requested_at timestamptz,
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.withdrawal IS 'Money hosts and partners asked to take out of their wallet, and what Finance decided';
CREATE INDEX withdrawal_user_id_created_at_idx ON finance.withdrawal (user_id, created_at DESC);
CREATE INDEX withdrawal_status_created_at_idx ON finance.withdrawal (status, created_at DESC);

CREATE TABLE finance.withdrawal_allocation (
  withdrawal_id finance.record_id NOT NULL,
  position bigint NOT NULL,
  pod_id finance.record_id,
  pod_title text,
  release_id text,
  kind text,
  amount_paise bigint NOT NULL,
  PRIMARY KEY (withdrawal_id, position)
);
COMMENT ON TABLE finance.withdrawal_allocation IS 'Which pods a withdrawal pays for';

CREATE TABLE finance.payout_attempt (
  subject_id finance.record_id NOT NULL,
  position bigint NOT NULL,
  attempt bigint,
  subject_kind text NOT NULL,
  status text,
  razorpay_contact_id text,
  razorpay_fund_account_id text,
  razorpay_payout_id text,
  utr text,
  failure_reason text,
  idempotency_key text,
  initiated_by finance.record_id,
  initiated_at timestamptz,
  completed_at timestamptz,
  PRIMARY KEY (subject_id, position)
);
COMMENT ON TABLE finance.payout_attempt IS 'Every try to send a withdrawal or a transfer through Razorpay';
CREATE INDEX payout_attempt_razorpay_payout_id_idx ON finance.payout_attempt (razorpay_payout_id);

CREATE TABLE finance.money_transfer (
  id finance.record_id PRIMARY KEY,
  transfer_no text NOT NULL UNIQUE,
  request_id text UNIQUE,
  recipient_name text,
  category text,
  reason text,
  notes text,
  supporting_reference text,
  supporting_url text,
  recipient_user_id finance.record_id,
  initiated_by finance.record_id,
  approved_by finance.record_id,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  payout_method text,
  account_source text,
  initiated_by_name text,
  approved_by_name text,
  account_last4 text,
  payout_status text,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.money_transfer IS 'Money Finance sent to a person directly';
CREATE INDEX money_transfer_recipient_user_id_created_at_idx ON finance.money_transfer (recipient_user_id, created_at DESC);

CREATE TABLE finance.payout_event (
  id finance.record_id PRIMARY KEY,
  subject_kind text NOT NULL,
  subject_id text NOT NULL,
  action text NOT NULL,
  user_name text,
  reason text,
  actor_name text,
  actor_role text,
  payment_status text,
  razorpay_payout_id text,
  utr text,
  dedupe_key text UNIQUE,
  user_id finance.record_id,
  actor_id finance.record_id,
  requested_amount_paise bigint,
  approved_amount_paise bigint,
  created_at timestamptz
);
COMMENT ON TABLE finance.payout_event IS 'The history of withdrawals and transfers. Never changed afterwards';
CREATE INDEX payout_event_subject_id_created_at_idx ON finance.payout_event (subject_id, created_at);

CREATE TABLE finance.bank_check (
  id finance.record_id PRIMARY KEY,
  user_id finance.record_id,
  record_id finance.record_id,
  initiated_by finance.record_id,
  source text,
  record_label text,
  account_holder_name text,
  registered_name text,
  payout_method text,
  destination_last4 text,
  state text,
  verdict text,
  account_status text,
  failure_reason text,
  razorpay_contact_id text,
  razorpay_fund_account_id text,
  razorpay_validation_id text,
  completed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.bank_check IS 'Bank account checks made through Razorpay';
CREATE INDEX bank_check_record_id_idx ON finance.bank_check (record_id);

-- ---------------------------------------------------------------- invoice numbers
CREATE TABLE finance.invoice_series (
  id finance.record_id PRIMARY KEY,
  prefix text,
  last_number bigint,
  updated_at timestamptz
);
COMMENT ON TABLE finance.invoice_series IS 'The last invoice number given out';

-- ---------------------------------------------------------------- expenses
CREATE TABLE finance.expense (
  id finance.record_id PRIMARY KEY,
  expense_no text NOT NULL UNIQUE,
  date timestamptz,
  category text,
  description text,
  payment_method text,
  reference text,
  amount_paise bigint NOT NULL,
  created_at timestamptz,
  updated_at timestamptz,
  vendor_name text,
  attachment_url text,
  related_from_type text,
  related_from_name text,
  paid_by text,
  related_from_id finance.record_id,
  created_by finance.record_id,
  updated_by finance.record_id,
  compensation_status text,
  compensation_method text,
  compensation_reference text,
  compensated_amount_paise bigint,
  compensation_date timestamptz
);
COMMENT ON TABLE finance.expense IS 'What Duncit spent';
CREATE INDEX expense_date_idx ON finance.expense (date DESC);

CREATE TABLE finance.expense_refund (
  expense_id finance.record_id NOT NULL,
  refund_id text NOT NULL,
  note text,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  date timestamptz,
  created_at timestamptz,
  PRIMARY KEY (expense_id, refund_id)
);
COMMENT ON TABLE finance.expense_refund IS 'Money that came back on an expense';

CREATE TABLE finance.pod_expense (
  id finance.record_id PRIMARY KEY,
  expense_no text NOT NULL UNIQUE,
  date timestamptz,
  category text,
  description text,
  payment_method text,
  reference text,
  amount_paise bigint NOT NULL,
  created_at timestamptz,
  updated_at timestamptz,
  bill_number text,
  bill_url text,
  pod_id finance.record_id NOT NULL,
  created_by finance.record_id,
  vendor_name text
);
COMMENT ON TABLE finance.pod_expense IS 'What was spent on one pod';
CREATE INDEX pod_expense_pod_id_idx ON finance.pod_expense (pod_id);

CREATE TABLE finance.employee_expense (
  id finance.record_id PRIMARY KEY,
  claim_no text NOT NULL UNIQUE,
  date timestamptz,
  category text,
  description text,
  payment_method text,
  reference text,
  amount_paise bigint NOT NULL,
  created_at timestamptz,
  updated_at timestamptz,
  bill_number text,
  bill_url text,
  employee_id finance.record_id,
  reviewed_by finance.record_id,
  merchant text,
  status text NOT NULL,
  review_note text,
  reviewed_at timestamptz
);
COMMENT ON TABLE finance.employee_expense IS 'What employees spent and claimed back';
CREATE INDEX employee_expense_employee_id_created_at_idx ON finance.employee_expense (employee_id, created_at DESC);

-- ---------------------------------------------------------------- the money side of what is sold
CREATE TABLE finance.backout_refund (
  id finance.record_id PRIMARY KEY,
  backout_no text NOT NULL UNIQUE,
  status text,
  pod_id finance.record_id,
  user_id finance.record_id,
  member_id finance.record_id,
  payment_id finance.record_id,
  replacement_user_id finance.record_id,
  attempt_no bigint,
  seats bigint,
  seats_before bigint,
  coins_paid bigint,
  coins_refunded bigint,
  coins_earned_share bigint,
  coins_to_revoke bigint,
  coins_revoked bigint,
  deduction_pct numeric,
  payment_amount_paise bigint,
  refund_amount_paise bigint,
  refund_due_at timestamptz,
  refund_due_alerted_at timestamptz,
  cash_refund_processed_at timestamptz,
  coins_refund_processed_at timestamptz,
  earn_revoke_processed_at timestamptz,
  refund_processed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.backout_refund IS 'What a guest who left a pod gets back, in money and coins';
CREATE INDEX backout_refund_pod_id_idx ON finance.backout_refund (pod_id);
CREATE INDEX backout_refund_payment_id_idx ON finance.backout_refund (payment_id);

CREATE TABLE finance.order_payment (
  id finance.record_id PRIMARY KEY,
  order_no text NOT NULL UNIQUE,
  buyer_name text,
  payment_method text,
  fulfilment_method text,
  fulfilment_status text,
  shop text,
  payment_no text,
  buyer_id finance.record_id,
  pod_id finance.record_id,
  payment_id finance.record_id,
  items_total_paise bigint,
  shipping_charge_paise bigint,
  discount_total_paise bigint,
  round_off_paise bigint,
  total_paise bigint NOT NULL,
  cod_amount_paise bigint,
  coins_share numeric,
  cancel_reason text,
  cancelled_by text,
  refund_owed_as text,
  refund_owed_since timestamptz,
  cod_collected_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.order_payment IS 'The money side of each product order. shop says which shop sold it';
CREATE INDEX order_payment_payment_id_idx ON finance.order_payment (payment_id);
CREATE INDEX order_payment_created_at_idx ON finance.order_payment (created_at DESC);

CREATE TABLE finance.order_refund (
  id finance.record_id PRIMARY KEY,
  order_no text,
  payment_id finance.record_id,
  status text NOT NULL,
  amount_paise bigint CHECK (amount_paise >= 0),
  coins bigint,
  razorpay_refund_id text,
  error text,
  initiated_by text,
  finance_recorded boolean,
  attempted_at timestamptz,
  refunded_at timestamptz,
  shop text,
  order_id finance.record_id,
  reason text,
  return_no text,
  refund_mode text
);
COMMENT ON TABLE finance.order_refund IS 'Refunds of cancelled and returned orders';
CREATE INDEX order_refund_payment_id_idx ON finance.order_refund (payment_id);

CREATE TABLE finance.rental_charge (
  id finance.record_id PRIMARY KEY,
  payment_id finance.record_id NOT NULL,
  payment_no text,
  pod_id finance.record_id,
  venue_id finance.record_id,
  user_id finance.record_id,
  item_id finance.record_id,
  refunded_by finance.record_id,
  marked_by finance.record_id,
  gateway_refund_id finance.record_id,
  name text,
  unit text,
  status text,
  refund_status text,
  refund_ref text,
  release_id text,
  deposit_policy text,
  refund_gateway_status text,
  refund_review_reason text,
  damage_note text,
  units numeric,
  commission_pct numeric,
  quantity bigint,
  rate_paise bigint,
  rent_amount_paise bigint NOT NULL CHECK (rent_amount_paise >= 0),
  deposit_amount_paise bigint,
  commission_amount_paise bigint,
  venue_amount_paise bigint,
  damage_claim_paise bigint,
  refund_due_paise bigint,
  deposit_at_venue_paise bigint,
  refunded_amount_paise bigint,
  auto_released boolean,
  refunded_at timestamptz,
  marked_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.rental_charge IS 'Things rented for a pod: rent, deposit and what was returned';
CREATE INDEX rental_charge_pod_id_idx ON finance.rental_charge (pod_id);
CREATE INDEX rental_charge_payment_id_idx ON finance.rental_charge (payment_id);
CREATE INDEX rental_charge_venue_id_idx ON finance.rental_charge (venue_id);

CREATE TABLE finance.plan_purchase (
  id finance.record_id PRIMARY KEY,
  venue_id finance.record_id NOT NULL,
  plan text,
  method text,
  status text NOT NULL,
  razorpay_order_id text,
  razorpay_payment_id text,
  reference text,
  note text,
  bought_by_id text,
  recorded_by_id text,
  price_paise bigint,
  credit_paise bigint,
  gst_paise bigint,
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  gst_pct numeric,
  paid_at timestamptz,
  applied_at timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  checked_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.plan_purchase IS 'Venue plans bought';
CREATE INDEX plan_purchase_venue_id_created_at_idx ON finance.plan_purchase (venue_id, created_at DESC);

CREATE TABLE finance.plan_holding (
  id finance.record_id PRIMARY KEY,
  venue_id finance.record_id NOT NULL UNIQUE,
  plan text,
  requested_plan text,
  value_paise bigint,
  version bigint,
  applied_purchase_ids text[],
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.plan_holding IS 'The plan each venue has now';

CREATE TABLE finance.commission_waiver (
  id finance.record_id PRIMARY KEY,
  offer_id finance.record_id,
  member_id finance.record_id,
  user_id finance.record_id,
  venue_id finance.record_id,
  pod_id finance.record_id NOT NULL,
  kind text,
  pod_title text,
  status text NOT NULL,
  release_reason text,
  discount_pct numeric,
  components text[],
  live boolean,
  pod_revenue_paise bigint,
  host_receives_paise bigint,
  venue_receives_paise bigint,
  waived_platform_fee_paise bigint,
  waived_host_commission_paise bigint,
  waived_venue_commission_paise bigint,
  waived_club_admin_paise bigint,
  waived_duncit_paise bigint,
  reserved_at timestamptz,
  settled_at timestamptz,
  released_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE finance.commission_waiver IS 'Commission Duncit did not take because of an offer';
CREATE INDEX commission_waiver_pod_id_idx ON finance.commission_waiver (pod_id);

-- ---------------------------------------------------------------- salaries: read through the HR portal only
CREATE TABLE restricted.payroll_run (
  id finance.record_id PRIMARY KEY,
  month text NOT NULL,
  status text NOT NULL,
  scheduled_pay_date text,
  pay_on text,
  source text,
  employees bigint,
  held bigint,
  gross_paise bigint,
  deductions_paise bigint,
  net_paise bigint,
  employer_paise bigint,
  computed_at timestamptz,
  approved_by jsonb,
  approved_at timestamptz,
  released_by jsonb,
  released_at timestamptz,
  live boolean,
  revision bigint,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE restricted.payroll_run IS 'Salary runs';

CREATE TABLE restricted.payroll_line (
  id finance.record_id PRIMARY KEY,
  run_id finance.record_id NOT NULL,
  employee_id finance.record_id,
  user_id finance.record_id,
  compensation_id finance.record_id,
  month text,
  line_ref text NOT NULL UNIQUE,
  currency text,
  employee_name text,
  employee_code text,
  employee_job_title text,
  employee_department text,
  days_in_month numeric,
  payable_days numeric,
  lop_days numeric,
  gross_paise bigint,
  deductions_paise bigint,
  net_paise bigint NOT NULL,
  employer_paise bigint,
  earnings jsonb,
  variable jsonb,
  deductions jsonb,
  employer jsonb,
  adjustments jsonb,
  hold jsonb,
  issues text[],
  bank_account_holder_name text,
  bank_account_number_sealed text,
  bank_account_last4 text,
  bank_ifsc text,
  bank_bank_name text,
  payout_status text,
  payout_razorpay_payout_id text,
  payout_utr text,
  payout_failure_reason text,
  payout_idempotency_key text,
  payout_attempt bigint,
  payout_initiated_at timestamptz,
  payout_completed_at timestamptz,
  published boolean,
  created_at timestamptz,
  updated_at timestamptz
);
COMMENT ON TABLE restricted.payroll_line IS 'One salary per employee and month';
CREATE INDEX payroll_line_run_id_idx ON restricted.payroll_line (run_id);

CREATE TABLE restricted.payroll_claim (
  id finance.record_id PRIMARY KEY,
  target_id finance.record_id,
  run_id finance.record_id,
  line_id finance.record_id,
  employee_id finance.record_id,
  created_at timestamptz
);
COMMENT ON TABLE restricted.payroll_claim IS 'Variable pay already paid, so that it is never paid twice';

CREATE TABLE restricted.payroll_event (
  id finance.record_id PRIMARY KEY,
  run_id finance.record_id,
  line_id finance.record_id,
  action text,
  note text,
  actor jsonb,
  detail jsonb,
  created_at timestamptz
);
COMMENT ON TABLE restricted.payroll_event IS 'The history of salary runs';
CREATE INDEX payroll_event_run_id_created_at_idx ON restricted.payroll_event (run_id, created_at);

-- ---------------------------------------------------------------- what the database itself makes sure of
-- An account is made the first time something mentions it.
CREATE FUNCTION finance.open_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO finance.ledger_account (id, owner_type, owner_ref, kind, currency)
  VALUES (NEW.account_id, split_part(NEW.account_id, ':', 1), split_part(NEW.account_id, ':', 2), split_part(NEW.account_id, ':', 3), NEW.currency)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER open_account BEFORE INSERT OR UPDATE ON finance.journal_line FOR EACH ROW EXECUTE FUNCTION finance.open_account();
CREATE TRIGGER open_account BEFORE INSERT OR UPDATE ON finance.account_balance FOR EACH ROW EXECUTE FUNCTION finance.open_account();
ALTER TABLE finance.journal_line ADD FOREIGN KEY (account_id, currency) REFERENCES finance.ledger_account (id, currency);
ALTER TABLE finance.account_balance ADD FOREIGN KEY (account_id, currency) REFERENCES finance.ledger_account (id, currency);

-- The lines of an entry are written in one statement, and at its end they add up to zero or none is kept.
CREATE FUNCTION finance.entry_adds_up() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM finance.journal_line WHERE entry_id = NEW.entry_id GROUP BY currency HAVING sum(amount_minor) <> 0) THEN
    RAISE EXCEPTION 'The lines of an entry do not add up to zero' USING ERRCODE = 'check_violation', TABLE = 'journal_line', CONSTRAINT = 'entry_adds_up';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER entry_adds_up AFTER INSERT OR UPDATE ON finance.journal_line FOR EACH ROW EXECUTE FUNCTION finance.entry_adds_up();

-- ---------------------------------------------------------------- the proof that nothing is missing
CREATE TABLE finance.migration_check (
  name text PRIMARY KEY,
  expected bigint NOT NULL,
  found bigint NOT NULL,
  ok boolean GENERATED ALWAYS AS (expected = found) STORED,
  checked_at timestamptz NOT NULL DEFAULT now(),
  failing_since timestamptz
);
COMMENT ON TABLE finance.migration_check IS 'MongoDB and PostgreSQL compared: records, totals and balances. expected is what MongoDB says, found is what is here';

CREATE VIEW finance.balance_check AS
SELECT coalesce(b.account_id, m.account_id) AS account_id,
       coalesce(b.currency, m.currency) AS currency,
       coalesce(b.balance_minor, 0) AS balance_minor,
       coalesce(m.moved_minor, 0)::bigint AS movements_minor,
       coalesce(b.balance_minor, 0) = coalesce(m.moved_minor, 0) AS ok
FROM finance.account_balance b
FULL JOIN (
  SELECT account_id, currency, sum(amount_minor) AS moved_minor
  FROM finance.journal_line WHERE account_id NOT LIKE 'DUNCIT:%' GROUP BY account_id, currency
) m ON m.account_id = b.account_id;
COMMENT ON VIEW finance.balance_check IS 'Each balance next to the sum of its movements. ok is false when they differ';

CREATE VIEW finance.release_check AS
SELECT coalesce(r.release_no, c.release_id) AS release_no, r.pod_title, r.kind, r.status,
       CASE WHEN r.status = 'APPROVED' THEN coalesce(r.approved_amount_paise, r.amount_requested_paise) ELSE 0 END AS owed_paise,
       coalesce(c.credited_paise, 0)::bigint AS credited_paise,
       CASE WHEN r.status = 'APPROVED' THEN coalesce(r.approved_amount_paise, r.amount_requested_paise) ELSE 0 END = coalesce(c.credited_paise, 0) AS ok
FROM finance.payment_release r
FULL JOIN (
  SELECT release_id, sum(amount_minor) AS credited_paise
  FROM finance.journal_entry WHERE event_type = 'POD_COMPLETION' AND release_id IS NOT NULL GROUP BY release_id
) c ON c.release_id = r.release_no;
COMMENT ON VIEW finance.release_check IS 'What each approved release owes next to what reached the wallet. ok is false when they differ';

CREATE VIEW finance.trial_balance AS
SELECT currency, sum(amount_minor)::bigint AS total_minor, count(DISTINCT entry_id) AS entries
FROM finance.journal_line GROUP BY currency;
COMMENT ON VIEW finance.trial_balance IS 'All movements added together, per currency. total_minor is always zero';

-- ---------------------------------------------------------------- the same, easy to read
CREATE VIEW finance.wallet_log AS
SELECT e.occurred_at AS at, e.user_id, e.direction, e.event_type AS why, round(e.amount_minor / 100.0, 2) AS amount,
       round(e.balance_after_minor / 100.0, 2) AS balance_after, e.reason, e.pod_id, e.release_id, e.withdrawal_id, e.id
FROM finance.journal_entry e WHERE e.account_id LIKE 'USER:%:WALLET:INR';
COMMENT ON VIEW finance.wallet_log IS 'Wallet transactions, one row per movement. Amounts are in rupees';

CREATE VIEW finance.coin_log AS
SELECT e.occurred_at AS at, e.user_id, e.direction, e.event_type AS why, e.amount_minor AS coins, e.balance_after_minor AS balance_after,
       e.reason, e.payment_id, e.backout_id, e.referral_id, e.gift_card_id, l.remaining, l.expires_at, e.id
FROM finance.journal_entry e LEFT JOIN finance.coin_lot l ON l.id = e.id WHERE e.currency = 'COIN';
COMMENT ON VIEW finance.coin_log IS 'Duncit Coin transactions, one row per movement, in coins';

CREATE VIEW finance.withdrawal_log AS
SELECT w.withdrawal_no, w.beneficiary_name, w.withdrawer_role, w.status, w.approval_status, round(w.amount_paise / 100.0, 2) AS amount,
       round(w.approved_amount_paise / 100.0, 2) AS approved_amount, w.payout_method, w.account_last4, a.status AS payout_status, a.utr, a.failure_reason,
       w.requested_at, w.paid_at, w.user_id, w.id
FROM finance.withdrawal w
LEFT JOIN LATERAL (SELECT status, utr, failure_reason FROM finance.payout_attempt WHERE subject_id = w.id ORDER BY position DESC LIMIT 1) a ON true;
COMMENT ON VIEW finance.withdrawal_log IS 'Withdrawals with the last try to pay them. Amounts are in rupees';

CREATE VIEW finance.pod_settlement AS
SELECT pod_id, max(pod_title) AS pod_title, count(*) AS releases, count(*) FILTER (WHERE status = 'PENDING') AS pending,
       round(sum(amount_requested_paise) FILTER (WHERE status <> 'REJECTED') / 100.0, 2) AS requested,
       round(sum(coalesce(approved_amount_paise, amount_requested_paise)) FILTER (WHERE status = 'APPROVED') / 100.0, 2) AS approved,
       min(requested_at) AS requested_at, max(reviewed_at) AS reviewed_at
FROM finance.payment_release GROUP BY pod_id;
COMMENT ON VIEW finance.pod_settlement IS 'What each finished pod pays out to its host, venue and club together. Amounts are in rupees';
`;
