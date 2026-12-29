/** Whether PostgreSQL owns the financial records: nothing is written to them that it has not promised to keep. */
export const POSTGRES_OWNS = /* SQL */ `
ALTER TABLE finance.write_switch
  ADD COLUMN owns boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT owns_only_records_it_decides CHECK (NOT owns OR (flow = 'records' AND decides));
COMMENT ON COLUMN finance.write_switch.owns IS 'records only. On: every write to a financial record happens in both databases or in neither, and does not happen while PostgreSQL is away. Off: MongoDB goes on alone when PostgreSQL is away';

-- What MongoDB holds with an index of its own, for records that never change these fields.
CREATE UNIQUE INDEX one_coin_movement_per_payment ON finance.journal_entry (payment_id, event_type, backout_id) NULLS NOT DISTINCT WHERE currency = 'COIN' AND payment_id IS NOT NULL;
CREATE UNIQUE INDEX one_coin_movement_per_referral ON finance.journal_entry (referral_id, event_type) WHERE currency = 'COIN' AND referral_id IS NOT NULL;
CREATE UNIQUE INDEX one_coin_movement_per_gift_card ON finance.journal_entry (gift_card_id, event_type) WHERE currency = 'COIN' AND gift_card_id IS NOT NULL;
CREATE UNIQUE INDEX one_coin_movement_per_rating ON finance.journal_entry (feedback_id, event_type) WHERE currency = 'COIN' AND feedback_id IS NOT NULL;
CREATE UNIQUE INDEX one_wallet_movement_per_release ON finance.journal_entry (release_id, direction) WHERE currency = 'INR' AND release_id IS NOT NULL;
CREATE UNIQUE INDEX one_movement_per_gift_card ON finance.journal_entry (account_id, event_type) WHERE account_id LIKE 'GIFT_CARD:%';
CREATE UNIQUE INDEX one_card_per_payment_line ON finance.gift_card (payment_id, line_index) NULLS NOT DISTINCT WHERE payment_id IS NOT NULL;
CREATE UNIQUE INDEX one_rental_per_payment_line ON finance.rental_charge (payment_id, item_id) NULLS NOT DISTINCT;

-- Owning needs a server that can promise to keep a transaction, and balances that PostgreSQL decides too.
CREATE FUNCTION finance.may_own() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM finance.write_switch WHERE flow = 'records' AND owns) THEN
    RETURN NULL;
  END IF;
  IF current_setting('max_prepared_transactions')::int = 0 THEN
    RAISE EXCEPTION 'PostgreSQL cannot own the records while max_prepared_transactions is 0';
  END IF;
  IF NOT EXISTS (SELECT FROM finance.write_switch WHERE flow = 'balances' AND decides) THEN
    RAISE EXCEPTION 'PostgreSQL cannot own the records while it does not decide the balances';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER may_own AFTER INSERT OR UPDATE ON finance.write_switch FOR EACH STATEMENT EXECUTE FUNCTION finance.may_own();

-- The few records a person may delete. The everyday role can delete nothing by itself: it asks here, and is told
-- false for everything else, such as a payment.
CREATE FUNCTION finance.remove_records(from_collection text, ids text[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT has_table_privilege(session_user, 'finance.expense', 'UPDATE') THEN
    RAISE EXCEPTION 'Only the server may remove records' USING ERRCODE = 'insufficient_privilege';
  END IF;
  CASE from_collection
    WHEN 'expenses' THEN
      DELETE FROM finance.expense_refund WHERE expense_id = ANY (ids);
      DELETE FROM finance.expense WHERE id = ANY (ids);
    WHEN 'podexpenses' THEN DELETE FROM finance.pod_expense WHERE id = ANY (ids);
    WHEN 'employeeexpenses' THEN DELETE FROM finance.employee_expense WHERE id = ANY (ids);
    WHEN 'hr_payroll_runs' THEN DELETE FROM restricted.payroll_run WHERE id = ANY (ids);
    WHEN 'hr_payroll_lines' THEN DELETE FROM restricted.payroll_line WHERE id = ANY (ids);
    WHEN 'hr_payroll_variable_claims' THEN DELETE FROM restricted.payroll_claim WHERE id = ANY (ids);
    ELSE RETURN false;
  END CASE;
  DELETE FROM restricted.source_document d WHERE d.collection = from_collection AND d.id = ANY (ids);
  RETURN true;
END $$;
`;
