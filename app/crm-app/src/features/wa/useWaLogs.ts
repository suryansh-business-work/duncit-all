import { useCallback, useMemo, useState } from 'react';

import type { ListSort } from '@/components/list-controls';
import type { TableFilterInput, WaPageInput } from '@/generated/graphql/graphql';
import { CrmAppWaGatewayLogsDocument } from '@/graphql/waOps';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import type { WaLog } from './types';
import { useWaTable } from './useWaTable';

export type LogView = 'open' | 'handled' | 'all';

const VIEW_FILTERS: Readonly<Record<LogView, readonly TableFilterInput[]>> = {
  open: [{ field: 'is_open', op: 'is_true' }],
  handled: [{ field: 'is_open', op: 'is_false' }],
  all: [],
};

const NEWEST_FIRST: ListSort = { field: 'last_at', dir: 'desc' };

/** The gateway log, newest first: open or handled, sorted, filtered and searched on the server. */
export function useWaLogs() {
  const { t } = useTranslation();
  const [view, setView] = useState<LogView>('open');
  const { controls, set, order } = useWaTable(NEWEST_FIRST);
  /** The logs the view shows, whatever page it is on. */
  const query = useMemo<WaPageInput>(
    () => ({ ...set, filters: [...VIEW_FILTERS[view], ...set.filters] }),
    [set, view],
  );
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waGatewayLogs } = await gqlRequest(CrmAppWaGatewayLogsDocument, {
        input: { ...query, ...order, page, page_size: pageSize },
      });
      return { rows: waGatewayLogs.items, total: waGatewayLogs.total };
    },
    [query, order],
  );
  const list = usePagedSearch<WaLog>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: 'crm-app/WaLogs',
  });
  return { view, setView, controls, query, list, fetchPage };
}
