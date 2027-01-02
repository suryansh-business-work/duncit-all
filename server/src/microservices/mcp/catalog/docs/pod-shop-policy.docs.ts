import type { FieldDocs } from '../field-docs';

/** A brand's own Pod Shop rules, and what is still missing from what a buyer must be told. */

const STAFF = 'Products team or Finance (SUPER_ADMIN, CITY_ADMIN, PRODUCTS_MANAGER or FINANCE_MANAGER).';
const BRAND = 'A brand id from ecomm_brands_table.';

export const POD_SHOP_POLICY_DOCS: FieldDocs = {
  'QUERY:brandPodShopPolicy': {
    summary: `A brand's Pod Shop rules: returns, delivery fee, free delivery, commission on refunds and customer care. Null means unset. ${STAFF}`,
    args: { brand_doc_id: BRAND },
  },
  'QUERY:podShopDisclosureGaps': {
    summary: `What a Pod Shop buyer must be shown that is still not on record. ${STAFF}`,
    args: { brand_doc_id: `${BRAND} Leave it out for Duncit's own products.` },
  },
  'MUTATION:saveBrandPodShopPolicy': {
    summary: `Replaces a brand's Pod Shop rules; what buyers are charged for delivery and may return changes for new orders at once. Read the current rules first and send them all: a field left out is cleared. ${STAFF}`,
    args: {
      brand_doc_id: BRAND,
      input: 'All the rules of the brand.',
      'input.returns_allowed': "true: every product of the brand can be returned within return_window_days. false: none can. Leave out to keep each product's own setting.",
      'input.return_window_days': '1–30 days after delivery. Required when returns_allowed is true.',
      'input.delivery_fee': 'Flat fee per parcel in rupees, 0 for free. Leave out to keep the courier rate.',
      'input.free_delivery_min': "Goods value per parcel from which delivery is free. Leave out to keep each product's own threshold.",
      'input.commission_returned_on_refund': "Whether Duncit's commission goes back on a refund. Recorded only; no amount is calculated.",
      'input.customer_care_phone': "The brand's published customer care number. Use only what the person gives you.",
      'input.customer_care_email': "The brand's published customer care email. Use only what the person gives you.",
    },
  },
};
