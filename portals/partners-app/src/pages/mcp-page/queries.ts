import { gql, type TypedDocumentNode } from '@apollo/client';
import type { PartnerMcpConnectorView } from '@duncit/utils';

/**
 * The partner MCP connectors (Venue, Host, Club Admin, Brand) and whether the
 * signed-in partner may use each. Only what the page draws.
 */
export const MY_PARTNER_MCP_CONNECTORS: TypedDocumentNode<{ myPartnerMcpConnectors: PartnerMcpConnectorView[] }> = gql`
  query MyPartnerMcpConnectors {
    myPartnerMcpConnectors {
      key
      label
      url
      tool_count
      accessible
      locked_reason
    }
  }
`;
