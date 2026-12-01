import { useCallback } from 'react';
import { fireAndForget, logs } from '@duncit/logs';
import type { TableFilterValue } from '@duncit/utils';

import type { ListColumn, ListSource } from '@/features/list-tools';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import { PAGE_SIZE, usePagedSearch, type Page } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListSort } from './listFields';
import { useListControls } from './useListControls';
import { usePullRefresh } from './usePullRefresh';

interface Options<Row> {
  /** The portal table's id: the name of a downloaded file. */
  id: string;
  /** What the list shows, for its tools. */
  label: string;
  /** The `<name>Table` query behind it. */
  table: string;
  /** One page of it; a module function, so the list is not read again on every render. */
  fetchRows: (query: TableQueryInput) => Promise<Page<Row>>;
  /** The portal table's columns, for a downloaded file. */
  columns: readonly ListColumn<Row>[];
  /** The portal table's own order; none means the server's. */
  defaultSort?: ListSort | null;
  /** Filters the screen itself adds; memoised by the caller. */
  pinned?: readonly TableFilterValue[];
  scope: string;
}

/**
 * One of the portal's server tables as a phone list: searched, filtered and
 * sorted on the server, read page by page, pulled down to refresh, with the
 * source its tools (download, change log, GET API) work on.
 */
export function useServerList<Row>(options: Options<Row>) {
  const { id, label, table, fetchRows, columns, defaultSort = null, pinned, scope } = options;
  const { t } = useTranslation();
  const controls = useListControls(defaultSort);
  const { toQuery } = controls;
  const fetchPage = useCallback(
    (page: number, pageSize: number) => fetchRows(toQuery(page, pageSize, pinned)),
    [fetchRows, toQuery, pinned],
  );
  const list = usePagedSearch<Row>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope,
  });
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, scope, 'refresh'),
    [refresh, scope],
  );
  const pull = usePullRefresh(refresh, scope);
  const query = toQuery(1, PAGE_SIZE, pinned);
  const source: ListSource<Row> = {
    id,
    label,
    columns,
    rows: list.rows,
    total: list.total,
    fetchPage,
    table: { name: table, variables: { query } },
  };
  return {
    ...list,
    controls,
    source,
    pull,
    reload,
    /** Changes with the view, so ticks made on one are not carried to another. */
    viewKey: JSON.stringify(query),
  };
}
