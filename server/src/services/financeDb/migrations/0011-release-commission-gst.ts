import { RELEASE_TAX } from './0010-release-tax';

const TAXED = 'coalesce(r.tax_withheld_paise, 0)';

/** The views of 0010 as they were, now also expecting the GST charged on top of commission to have stayed back. */
const VIEWS = RELEASE_TAX.slice(RELEASE_TAX.indexOf('CREATE OR REPLACE VIEW')).replaceAll(
  TAXED,
  `${TAXED} - coalesce(r.commission_gst_on_top_paise, 0)`
);

/** GST charged on top of Duncit's commission: taken from a seller payout at approval, beside TDS and TCS. */
export const RELEASE_COMMISSION_GST = /* SQL */ `
ALTER TABLE finance.payment_release ADD COLUMN commission_gst_on_top_paise bigint CHECK (commission_gst_on_top_paise >= 0);
COMMENT ON COLUMN finance.payment_release.commission_gst_on_top_paise IS 'GST on the commission, charged on top of it. The wallet is credited what was approved less this and the tax withheld';
${VIEWS}
`;
