import { useMemo } from 'react';
import { gql, type TypedDocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import type { ClickstreamMyAccess } from '@duncit/gql-types';

/**
 * Clickstream & Behaviour's own permissions (server:
 * clickstream.permissions.ts). The server decides every operation; the console
 * only reads what the signed-in person holds, to hide or disable what they
 * cannot do instead of letting them press it and fail.
 */
export type ClickstreamPermission =
  | 'clickstream.analytics.global.view'
  | 'clickstream.analytics.user.view'
  | 'clickstream.heatmaps.view'
  | 'clickstream.replays.view'
  | 'clickstream.recordings.view'
  | 'clickstream.simulator.access'
  | 'clickstream.config.manage'
  | 'clickstream.recording_config.manage'
  | 'clickstream.storage.manage'
  | 'clickstream.retention.manage'
  | 'clickstream.scheduler.manage'
  | 'clickstream.export'
  | 'clickstream.delete.preview'
  | 'clickstream.delete.execute'
  | 'clickstream.audit.view'
  | 'clickstream.mcp.access';

export const MY_CLICKSTREAM_ACCESS: TypedDocumentNode<{ myClickstreamAccess: ClickstreamMyAccess }> = gql`
  query MyClickstreamAccess {
    myClickstreamAccess {
      user_id
      actor_kind
      permissions
    }
  }
`;

export interface ClickstreamAccess {
  loading: boolean;
  error?: unknown;
  can: (permission: ClickstreamPermission) => boolean;
}

/** What the signed-in person may do here. Until the answer lands, nothing is allowed. */
export function useClickstreamAccess(): ClickstreamAccess {
  const { data, loading, error } = useQuery(MY_CLICKSTREAM_ACCESS);
  const held = data?.myClickstreamAccess.permissions;
  return useMemo(() => {
    const set = new Set(held ?? []);
    return { loading, error, can: (permission) => set.has(permission) };
  }, [held, loading, error]);
}
