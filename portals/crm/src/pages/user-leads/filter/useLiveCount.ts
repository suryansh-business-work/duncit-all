import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useDebouncedValue } from '@duncit/ui';
import { toWaFilterInput, type WaLeadFilter } from '@duncit/utils';
import { WA_COUNT_LEADS } from '../waLeads.gql';

const COUNT_DEBOUNCE_MS = 500;

/** How many leads a filter being edited matches, counted once the person stops changing it. */
export function useLiveCount(filter: WaLeadFilter, listId: string) {
  const now = JSON.stringify(toWaFilterInput(filter));
  const settled = useDebouncedValue(now, COUNT_DEBOUNCE_MS);
  const advanced = useMemo(() => JSON.parse(settled) as WaLeadFilter | null, [settled]);
  const { data, loading, error } = useQuery<{ waCountLeads: number }>(WA_COUNT_LEADS, {
    variables: { query: { advanced, list_id: listId || null } },
    skip: advanced === null,
    fetchPolicy: 'network-only',
  });
  return {
    /** Null until there is a finished rule to count by. */
    count: advanced === null ? null : (data?.waCountLeads ?? null),
    counting: now !== settled || loading,
    error,
  };
}
