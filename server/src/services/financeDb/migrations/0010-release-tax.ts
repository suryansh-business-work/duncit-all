import { ALL_MONEY } from './0002-all-money';
import { MONEY_RULES } from './0007-money-rules';

/** What the wallet is owed for an approved release, before and after TDS and TCS. */
const APPROVED = 'coalesce(r.approved_amount_paise, r.amount_requested_paise)';
const AFTER_TAX = `${APPROVED} - coalesce(r.tax_withheld_paise, 0)`;

/** An earlier view as it was, now expecting the wallet to hold what was approved less the tax withheld. */
function afterTax(sql: string, view: string): string {
  const from = sql.indexOf(`CREATE VIEW ${view} AS`);
  const definition = sql.slice(from, sql.indexOf(';', from) + 1);
  return definition.replace('CREATE VIEW', 'CREATE OR REPLACE VIEW').replaceAll(APPROVED, AFTER_TAX);
}

/** TDS and TCS withheld from a payout at approval: the wallet is credited the rest. */
export const RELEASE_TAX = /* SQL */ `
ALTER TABLE finance.payment_release ADD COLUMN tax_withheld_paise bigint CHECK (tax_withheld_paise >= 0);
COMMENT ON COLUMN finance.payment_release.tax_withheld_paise IS 'TDS and TCS recorded at approval. The wallet is credited what was approved less this';
${afterTax(ALL_MONEY, 'finance.release_check')}
${afterTax(MONEY_RULES, 'finance.broken_rule')}
`;
