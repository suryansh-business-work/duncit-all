/** Server-shaped brand answers, shared by these suites and the apps that mount the pages (`@duncit/brand-studio/test-fixtures`). */
type Over = Record<string, unknown>;

/** A brand row with every field the "Your brands" table document selects. */

export const brandRow = (over: Over = {}) => ({
  __typename: 'EcommBrand',
  id: 'b1',
  brand_no: 'BR-1',
  brand_name: 'Aurora Pets',
  logo_url: '',
  cover_image_url: '',
  tagline: 'Treats for happy tails',
  description: '',
  product_categories: ['Treats', 'Toys'],
  website_url: '',
  instagram_url: '',
  contact_person: 'Asha Verma',
  contact_email: 'asha@brand.example.com',
  contact_phone: '9876543210',
  registered_business_name: 'Aurora Pets LLP',
  gstin: '',
  pan: '',
  tan: '',
  established_year: 2020,
  address_line1: '',
  city: 'Pune',
  state: 'Maharashtra',
  postal_code: '411001',
  country: 'India',
  account_holder_name: '',
  account_number: '',
  ifsc_code: '',
  upi_id: '',
  documents: [],
  tags: [],
  status: 'DRAFT',
  is_active: true,
  live: false,
  live_since: null,
  integration_waived: false,
  reviewer_notes: '',
  submitted_at: null,
  approved_at: null,
  created_at: '2026-06-01T10:00:00.000Z',
  updated_at: '2026-07-01T10:00:00.000Z',
  shipping_mode: 'OWN_SHIPROCKET',
  completion: { __typename: 'BrandCompletion', percent: 40 },
  integrations: {
    __typename: 'BrandIntegrations',
    shiprocket: { __typename: 'BrandIntegrationStatus', connected: false },
    razorpay: { __typename: 'BrandIntegrationStatus', connected: false },
  },
  ...over,
});

export const connected = (shiprocket: boolean, razorpay: boolean) => ({
  __typename: 'BrandIntegrations',
  shiprocket: { __typename: 'BrandIntegrationStatus', connected: shiprocket },
  razorpay: { __typename: 'BrandIntegrationStatus', connected: razorpay },
});

export const brandsPage = (rows: unknown[]) => ({
  myEcommBrandsTable: { __typename: 'EcommBrandTablePage', total: rows.length, rows },
});

export const deletionRequest = (over: Over = {}) => ({
  __typename: 'CatalogDeletionRequest',
  id: 'r1',
  kind: 'BRAND',
  brand_id: 'b1',
  product_id: null,
  parent_id: null,
  status: 'PENDING',
  scheduled_for: '2026-08-10',
  blocked_reason: '',
  ...over,
});

const wizardIntegrationStatus = (provider: string, connected: boolean) => ({
  __typename: 'BrandIntegrationStatus',
  provider,
  configured: connected,
  connected,
  checked_at: null,
  message: '',
  details: [],
  identifier: '',
  has_secret: connected,
  pickup_location: '',
  live_mode: false,
  has_webhook_secret: false,
  sandbox: false,
  sandbox_identifier: '',
  has_sandbox_secret: false,
  sandbox_api_url: '',
  connection_id: null,
});

export const consent = (over: Over = {}) => ({
  __typename: 'BrandConsent',
  accepted: false,
  signed_name: '',
  signed_at: null,
  policy_slug: 'brand-partner-consent',
  policy_title: 'Brand Consent',
  content_hash: 'h1',
  current: false,
  available: true,
  ...over,
});

/** A brand as the wizard's MyEcommBrand document returns it. */
export const wizardBrand = (over: Over = {}) =>
  brandRow({
    shipping_mode: 'OWN_SHIPROCKET',
    integrations: {
      __typename: 'BrandIntegrations',
      shiprocket: wizardIntegrationStatus('SHIPROCKET', false),
      razorpay: wizardIntegrationStatus('RAZORPAY', false),
    },
    consent: consent(),
    completion: { __typename: 'BrandCompletion', percent: 0, next_step: 0, steps: [] },
    ...over,
  });

/** Every field a submission needs, in valid form, with the consent signed. */
export const completeBrand = (over: Over = {}) =>
  wizardBrand({
    brand_name: 'Aurora Pets',
    description: 'Treats and toys for happy dogs and cats.',
    logo_url: 'https://cdn.example.com/logo.png',
    registered_business_name: 'Aurora Pets LLP',
    gstin: '22AAAAA0000A1Z5',
    address_line1: '12 Industrial Area Phase 2',
    city: 'Pune',
    state: 'Maharashtra',
    postal_code: '411001',
    product_categories: ['Treats'],
    documents: [{ __typename: 'BrandDocument', type: 'GST', url: 'https://cdn.example.com/gst.pdf' }],
    consent: consent({ accepted: true, current: true, signed_name: 'Asha Verma', signed_at: '2026-07-01T10:00:00.000Z' }),
    ...over,
  });

export const policy = (over: Over = {}) => ({
  brandConsentPolicy: {
    __typename: 'BrandConsentPolicy',
    id: 'pol1',
    slug: 'brand-partner-consent',
    title: 'Brand Partner Consent',
    content: '<p>You agree to ship on time.</p>',
    is_active: true,
    updated_at: '2026-06-01T00:00:00.000Z',
    ...over,
  },
});

/** The brand's two integrations, as the wizard's document returns them. */
export const integrationsOf = (shiprocket: boolean, razorpay: boolean, razorpayIdentifier = '') => ({
  __typename: 'BrandIntegrations',
  shiprocket: wizardIntegrationStatus('SHIPROCKET', shiprocket),
  razorpay: { ...wizardIntegrationStatus('RAZORPAY', razorpay), identifier: razorpayIdentifier },
});

/** One vendor-check result the way the integration documents select it. */
export const integrationStatus = (provider: string, over: Over = {}) => ({
  __typename: 'BrandIntegrationStatus',
  provider,
  configured: true,
  connected: true,
  checked_at: null,
  message: '',
  details: [],
  identifier: provider === 'RAZORPAY' ? 'rzp_test_main' : 'ops@brand.example.com',
  has_secret: true,
  pickup_location: provider === 'SHIPROCKET' ? 'Primary' : '',
  live_mode: false,
  has_webhook_secret: false,
  sandbox: false,
  sandbox_identifier: '',
  has_sandbox_secret: false,
  sandbox_api_url: '',
  connection_id: null,
  ...over,
});

/** A saved connection of the partner. `over` goes onto the status unless it names `brands`. */
export const connection = (id: string, provider: 'RAZORPAY' | 'SHIPROCKET', label: string, over: Over = {}) => {
  const { brands = [], ...status } = over;
  return {
    __typename: 'PartnerIntegration',
    id,
    provider,
    label,
    status: integrationStatus(provider, status),
    brands,
  };
};
