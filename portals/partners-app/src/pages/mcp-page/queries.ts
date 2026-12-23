import { gql } from '@apollo/client';

/**
 * The partner MCP connectors (Venue, Host, Club Admin, Brand) and whether the
 * signed-in partner may use each. Only what the page draws.
 */
export const MY_PARTNER_MCP_CONNECTORS = gql`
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

/**
 * Why a connector cannot be used yet: the partner does not hold its role, the
 * venue is not on the plan that includes it, or it is not switched on yet.
 */
export type PartnerMcpLockedReason = 'NO_ROLE' | 'PLAN' | 'FLAG';

/**
 * Typed here until `@duncit/gql-types` is regenerated with the server's
 * `PartnerMcpConnector` type; the field names follow that type.
 */
export interface PartnerMcpConnector {
  key: string;
  label: string;
  url: string;
  tool_count: number;
  accessible: boolean;
  locked_reason: PartnerMcpLockedReason | null;
}

export interface MyPartnerMcpConnectorsData {
  myPartnerMcpConnectors: PartnerMcpConnector[];
}
