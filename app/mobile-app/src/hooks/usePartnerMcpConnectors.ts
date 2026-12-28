import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';
import type { PartnerMcpConnectorView } from '@duncit/utils';

import { PartnerMcpConnectorsDocument } from '@/graphql/partner-mcp';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { graphqlRequest } from '@/services/graphql.client';

/** The signed-in partner's MCP connectors: loading, failed, or the list. */
export function usePartnerMcpConnectors() {
  const [connectors, setConnectors] = useState<PartnerMcpConnectorView[]>([]);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const data = await graphqlRequest(PartnerMcpConnectorsDocument, undefined, { auth: true });
    setConnectors(data.myPartnerMcpConnectors);
    setFailed(false);
  }, []);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (error) => {
      logs.mobileApp.warn('partnerMcp', 'load', { error });
      setFailed(true);
    },
  });
  return { connectors, failed, isLoading, retry: refetch };
}
