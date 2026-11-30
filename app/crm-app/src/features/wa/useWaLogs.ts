import { useCallback, useMemo, useState } from 'react';

import type { TableFilterInput } from '@/generated/graphql/graphql';
import { CrmAppWaGatewayLogsDocument } from '@/graphql/waOps';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { WaLog } from './types';

export type LogView = 'open' | 'handled' | 'all';
export const LOG_LEVELS = ['ERROR', 'WARNING', 'INFO'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number] | 'ALL';

const VIEW_FILTERS: Readonly<Record<LogView, readonly TableFilterInput[]>> = {
  open: [{ field: 'is_open', op: 'is_true' }],
  handled: [{ field: 'is_open', op: 'is_false' }],
  all: [],
};

/** The gateway log, newest first: open or handled, by level and source, searched on the server. */
export function useWaLogs() {
  const { t } = useTranslation();
  const [view, setView] = useState<LogView>('open');
  const [level, setLevel] = useState<LogLevel>('ALL');
  const [source, setSource] = useState('ALL');
  const [search, setSearch] = useState('');
  const filters = useMemo<TableFilterInput[]>(() => {
    const chosen: TableFilterInput[] = [...VIEW_FILTERS[view]];
    if (level !== 'ALL') chosen.push({ field: 'level', op: 'eq', value: level });
    if (source !== 'ALL') chosen.push({ field: 'source', op: 'eq', value: source });
    return chosen;
  }, [view, level, source]);
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waGatewayLogs } = await gqlRequest(CrmAppWaGatewayLogsDocument, {
        input: {
          search: search.trim() || null,
          filters,
          page,
          page_size: pageSize,
          sort_by: 'last_at',
          sort_dir: 'desc',
        },
      });
      return { rows: waGatewayLogs.items, total: waGatewayLogs.total };
    },
    [search, filters],
  );
  const list = usePagedSearch<WaLog>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaLogs',
  });
  return { view, setView, level, setLevel, source, setSource, search, setSearch, list };
}
