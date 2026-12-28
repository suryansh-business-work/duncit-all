/**
 * Payments and everything that happened to them, plus what the copy from MongoDB
 * needs to keep.
 *
 * Money is whole paise in bigint columns named `*_paise`; coins are whole coins.
 * Ids are the MongoDB ids as text. Schema `finance` is what a person may look at;
 * contact details and the untouched originals are in `restricted`.
 *
 * No foreign keys between records yet: while MongoDB still owns them, a payment's
 * event may arrive before the payment does.
 */
export const PAYMENT_LOGS = /* SQL */ `
CREATE DOMAIN finance.record_id AS text CHECK (VALUE ~ '^[0-9a-f]{24}$');

-- ---------------------------------------------------------------- the copy itself
CREATE TABLE restricted.source_document (
  collection text NOT NULL,
  id text NOT NULL,
  doc json NOT NULL,
  hash text NOT NULL,
  copied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection, id)
);
COMMENT ON TABLE restricted.source_document IS 'Every copied MongoDB record exactly as it was, so nothing is lost';

CREATE TABLE restricted.copy_stream (
  id text PRIMARY KEY,
  resume_token jsonb,
  saved_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE finance.copy_state (
  collection text PRIMARY KEY,
  needs_copy boolean NOT NULL DEFAULT true,
  records bigint NOT NULL DEFAULT 0,
  changed_in_last_copy bigint NOT NULL DEFAULT 0,
  last_full_copy_at timestamptz,
  last_change_at timestamptz
);
COMMENT ON TABLE finance.copy_state IS 'How far the copy from MongoDB is, one row per kind of record';

CREATE TABLE finance.migration_exception (
  collection text NOT NULL,
  record_id text NOT NULL,
  field text NOT NULL,
  problem text NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  PRIMARY KEY (collection, record_id, field)
);
COMMENT ON TABLE finance.migration_exception IS 'Values that could not be copied as they were. The value itself is only in the original record';

-- ---------------------------------------------------------------- payments
CREATE TABLE finance.payment (
  id finance.record_id PRIMARY KEY,
  payment_no text NOT NULL UNIQUE,
  invoice_no text UNIQUE,
  status text NOT NULL CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')),
  sold_by text NOT NULL CHECK (sold_by IN ('POD_BOOKING', 'POD_SHOP', 'ECOMM', 'OTHER')),
  target_type text NOT NULL,
  description text,
  user_id finance.record_id,
  user_name text,
  pod_id finance.record_id,
  seats bigint,
  subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
  platform_fee_pct numeric(7, 4),
  platform_fee_paise bigint,
  gst_pct numeric(7, 4),
  gst_paise bigint,
  round_off_paise bigint,
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  currency_symbol text,
  ticket_paise bigint,
  ticket_gross_paise bigint,
  ticket_discount_paise bigint,
  ticket_discount_pct numeric(7, 4),
  products_paise bigint,
  shipping_paise bigint,
  rental_paise bigint,
  rental_rent_paise bigint,
  rental_deposit_paise bigint,
  original_total_paise bigint,
  coupon_discount_paise bigint,
  smart_incentive_paise bigint,
  smart_incentive_pct numeric(7, 4),
  coins_redeemed numeric(14, 2),
  coins_earned numeric(14, 2),
  gateway text NOT NULL,
  gateway_ref text,
  razorpay_order_id text,
  checkout_source text,
  checkout_url text,
  fulfilment_method text,
  store_channel text,
  store_payment_method text,
  checkout_group_id text,
  checkout_group_index bigint,
  checkout_group_size bigint,
  checkout_group_primary boolean,
  finalize_state text,
  finalize_attempts bigint,
  finalize_error text,
  finalized_at timestamptz,
  side_effect_attempts bigint,
  side_effects_lease_at timestamptz,
  reconcile_checked_at timestamptz,
  reconciled_at timestamptz,
  needs_refund boolean,
  refund_case_id finance.record_id,
  created_by finance.record_id,
  updated_by finance.record_id,
  paid_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz
);
COMMENT ON TABLE finance.payment IS 'One row per checkout: what was bought, the bill and how it ended';
CREATE INDEX payment_created ON finance.payment (created_at DESC, id);
CREATE INDEX payment_status ON finance.payment (status, created_at DESC);
CREATE INDEX payment_user ON finance.payment (user_id, created_at DESC);
CREATE INDEX payment_pod ON finance.payment (pod_id, created_at DESC);
CREATE INDEX payment_razorpay_order ON finance.payment (razorpay_order_id);

CREATE TABLE finance.payment_capture (
  payment_id finance.record_id PRIMARY KEY,
  razorpay_payment_id text NOT NULL,
  razorpay_account text,
  amount_paise bigint NOT NULL,
  captured_at timestamptz
);
COMMENT ON TABLE finance.payment_capture IS 'The Razorpay payment behind each checkout that has one';
CREATE INDEX payment_capture_razorpay ON finance.payment_capture (razorpay_payment_id);

CREATE TABLE finance.payment_step (
  payment_id finance.record_id NOT NULL,
  key text NOT NULL,
  position bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING', 'DONE', 'SKIPPED', 'FAILED')),
  detail text,
  refs text[],
  at timestamptz,
  PRIMARY KEY (payment_id, key)
);
COMMENT ON TABLE finance.payment_step IS 'What checkout did after the money arrived: ticket, invoice, stock, emails';

CREATE TABLE restricted.payment_billing (
  payment_id finance.record_id PRIMARY KEY,
  user_email text,
  user_phone text,
  legacy_address text,
  name text,
  email text,
  phone text,
  gstin text,
  line1 text,
  line2 text,
  landmark text,
  city text,
  state text,
  pincode text,
  country text
);
COMMENT ON TABLE restricted.payment_billing IS 'Contact and billing details of the buyer, as printed on the invoice';

CREATE TABLE finance.payment_refund (
  payment_id finance.record_id PRIMARY KEY,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  cancel_amount_paise bigint,
  reason text,
  backout_no text,
  initiated_by text,
  initiator_id text,
  gateway_status text,
  razorpay_refund_ids text[],
  refunded_at timestamptz
);
COMMENT ON TABLE finance.payment_refund IS 'What has been given back on a payment so far, one row per refunded payment';
CREATE INDEX payment_refund_time ON finance.payment_refund (refunded_at DESC);

CREATE TABLE finance.coupon_redemption (
  payment_id finance.record_id PRIMARY KEY,
  code text NOT NULL,
  user_id finance.record_id,
  discount_paise bigint,
  paid boolean NOT NULL
);
COMMENT ON TABLE finance.coupon_redemption IS 'Coupon codes entered at checkout; paid says whether that checkout was paid';
CREATE INDEX coupon_redemption_code ON finance.coupon_redemption (code);

-- ---------------------------------------------------------------- what happened to them
CREATE TABLE finance.payment_event (
  id finance.record_id PRIMARY KEY,
  payment_id finance.record_id NOT NULL,
  case_id finance.record_id,
  type text NOT NULL,
  source text NOT NULL,
  actor_id text,
  actor_name text,
  message text,
  status text,
  error_code text,
  error_description text,
  reason text,
  amount_paise bigint,
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_refund_id text,
  dedupe_key text UNIQUE,
  created_at timestamptz NOT NULL
);
COMMENT ON TABLE finance.payment_event IS 'The history of a payment, one row per thing that happened. Never changed afterwards';
CREATE INDEX payment_event_payment ON finance.payment_event (payment_id, created_at);
CREATE INDEX payment_event_time ON finance.payment_event (created_at DESC);

CREATE TABLE finance.gateway_event (
  id finance.record_id PRIMARY KEY,
  event_id text NOT NULL UNIQUE,
  event text,
  outcome text,
  error text,
  replays bigint,
  status text,
  amount_paise bigint,
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_refund_id text,
  error_code text,
  received_at timestamptz,
  processed_at timestamptz
);
COMMENT ON TABLE finance.gateway_event IS 'Messages Razorpay sent us, each kept once';
CREATE INDEX gateway_event_payment ON finance.gateway_event (razorpay_payment_id);
CREATE INDEX gateway_event_time ON finance.gateway_event (received_at DESC);

CREATE TABLE finance.gateway_refund (
  id finance.record_id PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  payment_id finance.record_id NOT NULL,
  payment_no text,
  pod_id finance.record_id,
  user_id finance.record_id,
  source text NOT NULL,
  reason text,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL,
  razorpay_payment_id text,
  razorpay_account text,
  razorpay_refund_id text,
  razorpay_status text,
  attempts bigint,
  last_error text,
  claimed_at timestamptz,
  next_attempt_at timestamptz,
  requested_at timestamptz,
  processed_at timestamptz,
  initiated_by text,
  initiator_id text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz
);
COMMENT ON TABLE finance.gateway_refund IS 'Refunds sent through Razorpay and how far each one got';
CREATE INDEX gateway_refund_payment ON finance.gateway_refund (payment_id);
CREATE INDEX gateway_refund_status ON finance.gateway_refund (status, next_attempt_at);

CREATE TABLE finance.payment_reversal (
  id finance.record_id PRIMARY KEY,
  payment_id finance.record_id NOT NULL UNIQUE,
  payment_no text NOT NULL,
  invoice_no text,
  pod_id finance.record_id,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  reason text,
  reversed_by finance.record_id,
  payouts jsonb,
  created_at timestamptz NOT NULL
);
COMMENT ON TABLE finance.payment_reversal IS 'Refunded bookings whose pod had already been paid out, with those payouts (amounts there are in rupees)';

CREATE TABLE finance.failed_payment_case (
  id finance.record_id PRIMARY KEY,
  payment_id finance.record_id NOT NULL UNIQUE,
  payment_no text,
  user_id finance.record_id,
  user_name text,
  pod_id finance.record_id,
  pod_title text,
  amount_paise bigint,
  currency_symbol text,
  razorpay_order_id text,
  razorpay_payment_id text,
  attempts bigint,
  retry_shown boolean,
  reported_by text[],
  error_code text,
  error_description text,
  error_reason text,
  error_source text,
  error_step text,
  error_at timestamptz,
  ticket_no text,
  verification_status text,
  verification_confidence numeric,
  verification_razorpay_status text,
  verification_matched_payment text,
  verification_notes text,
  verified_at timestamptz,
  review_decision text,
  review_note text,
  reviewed_by_name text,
  reviewed_at timestamptz,
  resolution_state text,
  resolution_note text,
  resolved_by_name text,
  resolved_at timestamptz,
  revision bigint,
  created_at timestamptz NOT NULL,
  updated_at timestamptz
);
COMMENT ON TABLE finance.failed_payment_case IS 'Payments that failed and what was found and decided about each';
CREATE INDEX failed_payment_case_state ON finance.failed_payment_case (resolution_state, created_at DESC);

CREATE TABLE finance.case_refund (
  case_id finance.record_id PRIMARY KEY,
  payment_id finance.record_id NOT NULL,
  status text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  razorpay_payment_id text,
  razorpay_refund_id text,
  attempts bigint,
  client_request_id text,
  error text,
  initiated_by text,
  initiated_by_name text,
  finance_recorded boolean,
  claimed_at timestamptz,
  attempted_at timestamptz,
  refunded_at timestamptz
);
COMMENT ON TABLE finance.case_refund IS 'Refunds given from a failed payment''s case';

CREATE TABLE finance.payment_release (
  id finance.record_id PRIMARY KEY,
  release_no text NOT NULL UNIQUE,
  batch_id text,
  kind text NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  pod_id finance.record_id NOT NULL,
  pod_title text,
  venue_id finance.record_id,
  host_user_id finance.record_id,
  beneficiary_name text,
  amount_requested_paise bigint NOT NULL CHECK (amount_requested_paise >= 0),
  approved_amount_paise bigint CHECK (approved_amount_paise >= 0),
  approval_type text,
  approval_reason text,
  shortfall_funding_note text,
  notes text,
  requested_by finance.record_id,
  requested_at timestamptz,
  reviewed_by finance.record_id,
  reviewed_at timestamptz,
  breakdown jsonb,
  created_at timestamptz NOT NULL,
  updated_at timestamptz
);
COMMENT ON TABLE finance.payment_release IS 'Payouts asked for after a pod and what Finance decided. The breakdown is frozen, in rupees';
CREATE INDEX payment_release_status ON finance.payment_release (status, created_at DESC);
CREATE INDEX payment_release_pod ON finance.payment_release (pod_id);

-- ---------------------------------------------------------------- the same, easy to read
CREATE VIEW finance.payment_log AS
SELECT
  p.payment_no,
  p.invoice_no,
  p.status,
  p.sold_by,
  p.description,
  p.user_name AS buyer,
  round(p.total_paise / 100.0, 2) AS amount,
  round(p.subtotal_paise / 100.0, 2) AS subtotal,
  round(p.platform_fee_paise / 100.0, 2) AS platform_fee,
  round(p.gst_paise / 100.0, 2) AS gst,
  c.code AS coupon,
  round(p.coupon_discount_paise / 100.0, 2) AS coupon_discount,
  p.coins_redeemed AS coins_used,
  p.coins_earned,
  round(r.amount_paise / 100.0, 2) AS refunded,
  r.reason AS refund_reason,
  r.gateway_status AS refund_status,
  r.refunded_at,
  p.needs_refund,
  p.finalize_state AS booking_state,
  p.finalize_error AS booking_error,
  f.resolution_state AS failed_case,
  f.error_description AS failure,
  p.gateway,
  p.razorpay_order_id,
  k.razorpay_payment_id,
  p.pod_id,
  p.user_id,
  p.paid_at,
  p.created_at,
  p.id
FROM finance.payment p
LEFT JOIN finance.payment_capture k ON k.payment_id = p.id
LEFT JOIN finance.coupon_redemption c ON c.payment_id = p.id
LEFT JOIN finance.payment_refund r ON r.payment_id = p.id
LEFT JOIN finance.failed_payment_case f ON f.payment_id = p.id;
COMMENT ON VIEW finance.payment_log IS 'Payment logs: one row per payment with its bill, refund and problems. Amounts are in rupees';

CREATE VIEW finance.payment_timeline AS
SELECT p.payment_no, t.at, t.kind, t.what, t.status, t.detail, t.by_whom, p.id
FROM finance.payment p
JOIN (
  SELECT payment_id, created_at AS at, 'EVENT' AS kind, type AS what, status,
         coalesce(message, error_description, reason) AS detail, coalesce(actor_name, source) AS by_whom
  FROM finance.payment_event
  UNION ALL
  SELECT payment_id, at, 'STEP', key, status, detail, NULL FROM finance.payment_step
  UNION ALL
  SELECT payment_id, coalesce(processed_at, requested_at, created_at), 'REFUND', source, status, coalesce(last_error, reason), initiated_by
  FROM finance.gateway_refund
) t ON t.payment_id = p.id;
COMMENT ON VIEW finance.payment_timeline IS 'Everything that happened to a payment: its steps, events and refunds. Filter by payment_no';
`;
