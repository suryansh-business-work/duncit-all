import { useCallback } from 'react';
import { useQuery } from '@apollo/client/react';
import { createLogger } from '@duncit/logs';
import { DuncitErrorBoundary, QueryGuard } from '@duncit/ui';
import { STRATEGIC_ENTITY } from '../queries';
import type { Entity } from '../types';
import NetworkWorkspace, { type NetworkOptions } from './NetworkWorkspace';

const logger = createLogger('portal');

/** The network of one known centre. Switching centre starts it afresh: no pick, filter or open drawer carries over. */
export default function StrategicNetwork({ anchorId, ...options }: Readonly<NetworkOptions & { anchorId: string }>) {
  const { data, loading, error, refetch } = useQuery<{ strategicEntity: Entity }>(STRATEGIC_ENTITY, { variables: { id: anchorId }, fetchPolicy: 'cache-and-network' });
  const reload = useCallback(() => {
    // The centre stays as last read when this fails; the next change reads it again.
    refetch().catch(() => undefined);
  }, [refetch]);
  const anchor = data?.strategicEntity;
  return (
    <DuncitErrorBoundary logger={logger} surface="portal" scope="page" resetKey={anchorId}>
      <QueryGuard loading={loading && !anchor} error={anchor ? undefined : error}>
        {anchor ? <NetworkWorkspace key={anchor.id} anchor={anchor} onAnchorChanged={reload} {...options} /> : null}
      </QueryGuard>
    </DuncitErrorBoundary>
  );
}
