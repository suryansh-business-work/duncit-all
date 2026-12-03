import { gql } from '@/generated/graphql';

/**
 * Brand Studio → Integrations: the Razorpay and ShipRocket accounts a partner
 * saves once and picks for each brand. Only the public half of a credential is
 * ever read back (`has_secret` says one is on file) — secrets are write-only.
 * RN twin of the Partner app's integrations/integrations.queries.
 */

export const BrandIntegrationStatusFragment = gql(`
  fragment MobileBrandIntegrationStatus on BrandIntegrationStatus {
    provider
    configured
    connected
    checked_at
    message
    details
    identifier
    has_secret
    pickup_location
    live_mode
    has_webhook_secret
    sandbox
    sandbox_identifier
    has_sandbox_secret
    sandbox_api_url
  }
`);

export const PartnerIntegrationFieldsFragment = gql(`
  fragment MobilePartnerIntegration on PartnerIntegration {
    id
    provider
    label
    status {
      ...MobileBrandIntegrationStatus
    }
    brands {
      id
      brand_name
    }
  }
`);

export const MyPartnerIntegrationsDocument = gql(`
  query MobileMyPartnerIntegrations {
    myPartnerIntegrations {
      ...MobilePartnerIntegration
    }
  }
`);

export const SavePartnerIntegrationDocument = gql(`
  mutation MobileSavePartnerIntegration(
    $id: ID
    $provider: BrandIntegrationProvider!
    $input: PartnerIntegrationInput!
  ) {
    savePartnerIntegration(id: $id, provider: $provider, input: $input) {
      ...MobilePartnerIntegration
    }
  }
`);

export const RecheckPartnerIntegrationDocument = gql(`
  mutation MobileRecheckPartnerIntegration($id: ID!) {
    recheckPartnerIntegration(id: $id) {
      ...MobilePartnerIntegration
    }
  }
`);

export const DeletePartnerIntegrationDocument = gql(`
  mutation MobileDeletePartnerIntegration($id: ID!) {
    deletePartnerIntegration(id: $id)
  }
`);
