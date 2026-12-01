import { useEffect, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useApolloTableFetch, type TableGqlClient } from '@duncit/table';
import { RENDER_PENDING } from './labels';
import { RENDERS_TABLE, type RenderRow } from './queries';

export const TABLE_POLL_MS = 5000;

/**
 * The renders table's own fetch, read again every few seconds for as long as a
 * row on screen is waiting or being made, and not at all otherwise.
 */
export function useRendersTable() {
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [pending, setPending] = useState(false);
  const watched = useMemo<TableGqlClient>(
    () => ({
      query: async (options) => {
        const result = await (client as TableGqlClient).query(options);
        const rows: RenderRow[] = result.data.simulatorRendersTable.rows;
        setPending(rows.some((row) => RENDER_PENDING.has(row.status)));
        return result;
      },
    }),
    [client],
  );
  const fetchRows = useApolloTableFetch<RenderRow>(watched, RENDERS_TABLE, 'simulatorRendersTable');

  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(() => refetchRef.current?.(), TABLE_POLL_MS);
    return () => clearInterval(timer);
  }, [pending]);

  return { fetchRows, refetchRef };
}
