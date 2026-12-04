import { gql, type TypedDocumentNode } from '@apollo/client';
import type { IntegrationProvider } from '@duncit/forms/schemas';

/**
 * Brand Studio → Integrations: the partner's saved ShipRocket and Razorpay
 * connections (never a secret), saving, rechecking and deleting them. Native
 * twin: graphql/brand-integrations.
 */

export interface IntegrationStatus {
  provider: string;
  configured: boolean;
  connected: boolean;
  checked_at: string | null;
  message: string | null;
  details: string[];
  identifier: string;
  has_secret: boolean;
  pickup_location: string;
  live_mode: boolean;
  has_webhook_secret: boolean;
  sandbox: boolean;
  sandbox_identifier: string | null;
  has_sandbox_secret: boolean;
  sandbox_api_url: string | null;
}

export interface PartnerIntegration {
  id: string;
  provider: string;
  label: string;
  status: IntegrationStatus;
  brands: Array<{ id: string; brand_name: string }>;
}

const PARTNER_INTEGRATION = gql`
  fragment MwebPartnerIntegration on PartnerIntegration {
    id
    provider
    label
    status {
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
    brands {
      id
      brand_name
    }
  }
`;

export const MY_PARTNER_INTEGRATIONS: TypedDocumentNode<{ myPartnerIntegrations: PartnerIntegration[] }> = gql`
  query MwebMyPartnerIntegrations {
    myPartnerIntegrations {
      ...MwebPartnerIntegration
    }
  }
  ${PARTNER_INTEGRATION}
`;

export const SAVE_PARTNER_INTEGRATION: TypedDocumentNode<
  { savePartnerIntegration: PartnerIntegration },
  { id: string | null; provider: IntegrationProvider; input: Record<string, unknown> }
> = gql`
  mutation MwebSavePartnerIntegration($id: ID, $provider: BrandIntegrationProvider!, $input: PartnerIntegrationInput!) {
    savePartnerIntegration(id: $id, provider: $provider, input: $input) {
      ...MwebPartnerIntegration
    }
  }
  ${PARTNER_INTEGRATION}
`;

export const RECHECK_PARTNER_INTEGRATION: TypedDocumentNode<{ recheckPartnerIntegration: PartnerIntegration }, { id: string }> = gql`
  mutation MwebRecheckPartnerIntegration($id: ID!) {
    recheckPartnerIntegration(id: $id) {
      ...MwebPartnerIntegration
    }
  }
  ${PARTNER_INTEGRATION}
`;

export const DELETE_PARTNER_INTEGRATION: TypedDocumentNode<{ deletePartnerIntegration: boolean }, { id: string }> = gql`
  mutation MwebDeletePartnerIntegration($id: ID!) {
    deletePartnerIntegration(id: $id)
  }
`;
