/**
 * What must be true of every record, whoever wrote it. A rule here is one the code
 * already keeps; this is the second pair of eyes that does not share its mistakes.
 * Five paise are let go, for parts of a refund that were each rounded.
 */
export const MONEY_RULES = /* SQL */ `
CREATE VIEW finance.broken_rule AS
SELECT 'more was refunded than was paid' AS rule, r.payment_id AS record_id, true AS at_once
FROM finance.payment_refund r JOIN finance.payment p ON p.id = r.payment_id
WHERE r.amount_paise > p.total_paise + 5
UNION ALL
SELECT 'Razorpay was asked to refund more than was paid', g.id, true
FROM finance.gateway_refund g JOIN finance.payment p ON p.id = g.payment_id
WHERE g.status <> 'NOT_APPLICABLE'
  AND (SELECT sum(o.amount_paise) FROM finance.gateway_refund o WHERE o.payment_id = g.payment_id AND o.status <> 'NOT_APPLICABLE') > p.total_paise + 5
UNION ALL
SELECT 'one Razorpay payment paid for two checkouts', c.payment_id, true
FROM finance.payment_capture c JOIN finance.payment p ON p.id = c.payment_id
WHERE p.status = 'SUCCESS' AND p.gateway = 'RAZORPAY' AND EXISTS (
  SELECT FROM finance.payment_capture o JOIN finance.payment q ON q.id = o.payment_id
  WHERE o.razorpay_payment_id = c.razorpay_payment_id AND o.payment_id <> c.payment_id AND q.status = 'SUCCESS'
    AND coalesce(q.checkout_group_id, q.id) <> coalesce(p.checkout_group_id, p.id))
UNION ALL
SELECT 'a guest who left gets back more than they paid', b.id, true
FROM finance.backout_refund b WHERE b.refund_amount_paise > b.payment_amount_paise + 5
UNION ALL
SELECT 'more was approved than was asked for', w.id, true
FROM finance.withdrawal w WHERE w.approved_amount_paise > coalesce(w.requested_amount_paise, w.amount_paise)
UNION ALL
SELECT 'more of an order was refunded than it cost', r.id, true
FROM finance.order_refund r JOIN finance.order_payment o ON o.id = r.order_id
WHERE (SELECT sum(x.amount_paise) FROM finance.order_refund x WHERE x.order_id = r.order_id) > o.total_paise + 5
UNION ALL
SELECT 'more of a rental goes back than was paid for it', b.id, true
FROM finance.rental_charge b WHERE greatest(b.refund_due_paise, b.refunded_amount_paise) > b.rent_amount_paise + coalesce(b.deposit_amount_paise, 0) + 5
UNION ALL
SELECT 'one Razorpay payment paid for two plans', p.id, true
FROM finance.plan_purchase p WHERE p.status = 'PAID' AND p.razorpay_payment_id <> '' AND EXISTS (
  SELECT FROM finance.plan_purchase o WHERE o.razorpay_payment_id = p.razorpay_payment_id AND o.id <> p.id AND o.status = 'PAID')
UNION ALL
SELECT 'a withdrawal and what left the wallet for it differ', w.id, false
FROM finance.withdrawal w JOIN LATERAL (
  SELECT count(*) AS movements, sum(CASE direction WHEN 'DEBIT' THEN amount_minor ELSE -amount_minor END) AS taken
  FROM finance.journal_entry e WHERE e.withdrawal_id = w.withdrawal_no
) e ON e.movements > 0
WHERE e.taken <> CASE w.status WHEN 'REJECTED' THEN 0 ELSE w.amount_paise END
UNION ALL
SELECT 'a release reached the wallet with another amount than was approved', r.id, false
FROM finance.payment_release r JOIN LATERAL (
  SELECT count(*) AS movements, sum(amount_minor) AS credited FROM finance.journal_entry e WHERE e.release_id = r.release_no AND e.event_type = 'POD_COMPLETION'
) e ON e.movements > 0
WHERE r.status <> 'APPROVED' OR e.credited <> coalesce(r.approved_amount_paise, r.amount_requested_paise);
COMMENT ON VIEW finance.broken_rule IS 'Records that break a rule of money, and which rule. Always empty. at_once: also asked before a transaction ends; the others compare with wallet movements, whose details arrive a moment later';
CREATE INDEX order_refund_order_id_idx ON finance.order_refund (order_id);
CREATE INDEX journal_entry_withdrawal_id_idx ON finance.journal_entry (withdrawal_id) WHERE withdrawal_id IS NOT NULL;
CREATE INDEX journal_entry_release_id_idx ON finance.journal_entry (release_id) WHERE release_id IS NOT NULL;
COMMENT ON COLUMN finance.write_switch.decides IS 'balances: a movement PostgreSQL refuses does not happen, and balances are read from it. records: a transaction that breaks a rule of money (broken_rule) does not happen. Off: MongoDB decides alone';
`;
