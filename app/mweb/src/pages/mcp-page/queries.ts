import { gql, type TypedDocumentNode } from '@apollo/client';
import type { PartnerMcpConnectorView } from '@duncit/utils';

/** The partner MCP connectors and whether the signed-in partner may use each. The Partner console's own query. */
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
