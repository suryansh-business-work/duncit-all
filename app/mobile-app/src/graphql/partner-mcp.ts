import { gql } from '@/generated/graphql';

/** The partner MCP connectors and whether the signed-in partner may use each. mWeb twin: MyPartnerMcpConnectors. */
export const PartnerMcpConnectorsDocument = gql(`
  query MobilePartnerMcpConnectors {
    myPartnerMcpConnectors {
      key
      label
      url
      tool_count
      accessible
      locked_reason
    }
  }
`);
