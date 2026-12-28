import { gql } from '@/generated/graphql';

/**
 * Brand Studio → the brand wizard: one own brand with what the server judges
 * about it (integrations, consent, progress), and every write the wizard makes.
 * RN twin of `@duncit/brand-studio`'s brand queries (Partner Brand — never the
 * ecomm.duncit.com store).
 */

export const BrandWizardFragment = gql(`
  fragment MobileBrandWizard on EcommBrand {
    id
    brand_name
    logo_url
    cover_image_url
    tagline
    description
    product_categories
    website_url
    instagram_url
    contact_person
    contact_email
    contact_phone
    registered_business_name
    gstin
    pan
    established_year
    address_line1
    city
    state
    postal_code
    country
    account_holder_name
    account_number
    ifsc_code
    upi_id
    documents {
      type
      url
    }
    status
    is_active
    live
    integration_waived
    reviewer_notes
    shipping_mode
    integrations {
      shiprocket {
        ...MobileBrandIntegrationStatus
        connection_id
      }
      razorpay {
        ...MobileBrandIntegrationStatus
        connection_id
      }
    }
    consent {
      accepted
      signed_name
      signed_at
      current
      available
    }
    completion {
      next_step
    }
  }
`);

/** The account a new brand's contact email starts from, and the brand itself once it is saved. */
export const BrandWizardDocument = gql(`
  query MobileBrandWizardRecord($id: ID!, $saved: Boolean!) {
    me {
      user_id
      email
    }
    myEcommBrand(brand_doc_id: $id) @include(if: $saved) {
      ...MobileBrandWizard
    }
  }
`);

export const SaveBrandDocument = gql(`
  mutation MobileSaveEcommBrand($id: ID, $input: EcommBrandInput!) {
    saveEcommBrand(brand_doc_id: $id, input: $input) {
      ...MobileBrandWizard
    }
  }
`);

export const SubmitBrandDocument = gql(`
  mutation MobileSubmitEcommBrand($id: ID!) {
    submitEcommBrand(brand_doc_id: $id) {
      id
      status
    }
  }
`);

export const WithdrawBrandDocument = gql(`
  mutation MobileWithdrawEcommBrand($id: ID!) {
    withdrawEcommBrand(brand_doc_id: $id) {
      id
      status
    }
  }
`);

export const BrandConsentPolicyDocument = gql(`
  query MobileBrandConsentPolicy {
    brandConsentPolicy {
      id
      title
      content
    }
  }
`);

export const SignBrandConsentDocument = gql(`
  mutation MobileSignBrandConsent($id: ID!, $signed_name: String!) {
    signBrandConsent(brand_doc_id: $id, signed_name: $signed_name) {
      accepted
      current
    }
  }
`);

/** Points a brand at one of the partner's saved accounts. */
export const UseBrandIntegrationDocument = gql(`
  mutation MobileUseBrandIntegration(
    $id: ID!
    $provider: BrandIntegrationProvider!
    $integration_id: ID!
  ) {
    useBrandIntegration(brand_doc_id: $id, provider: $provider, integration_id: $integration_id) {
      provider
      connected
    }
  }
`);

export const DisconnectBrandIntegrationDocument = gql(`
  mutation MobileDisconnectBrandIntegration($id: ID!, $provider: BrandIntegrationProvider!) {
    disconnectBrandIntegration(brand_doc_id: $id, provider: $provider) {
      provider
      connected
    }
  }
`);
