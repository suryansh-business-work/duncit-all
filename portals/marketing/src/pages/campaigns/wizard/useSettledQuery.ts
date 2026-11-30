import { useQuery } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { useDebouncedValue } from '@duncit/ui';

/**
 * A question asked of the server as something is being chosen or typed: once it
 * has settled, and only ever answered for what is on screen now. An answer to
 * an earlier question is dropped, however late it arrives.
 */
export function useSettledQuery<TData>(query: DocumentNode, variables: Record<string, unknown> | null, delayMs: number) {
  const asked = variables ? JSON.stringify(variables) : '';
  const settled = useDebouncedValue(asked, delayMs);
  const { data, error, loading, refetch } = useQuery<TData>(query, {
    variables: settled ? JSON.parse(settled) : undefined,
    skip: !settled,
    fetchPolicy: 'no-cache',
    notifyOnNetworkStatusChange: true,
  });
  const current = asked === settled;
  return {
    /** Nothing to ask about. */
    idle: !asked,
    loading: !current || loading,
    data: current && !loading ? data : undefined,
    error: current && !loading ? error : undefined,
    refetch,
  };
}
