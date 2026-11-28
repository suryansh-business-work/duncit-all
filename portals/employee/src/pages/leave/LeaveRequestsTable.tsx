import { useMemo, type MutableRefObject } from 'react';
import type { DocumentNode } from 'graphql';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch, type RowMenuItem } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { leaveRequestColumns } from './leave-columns';
import type { LeaveRequestRow } from './queries';

interface Props {
  query: DocumentNode;
  resultKey: 'myLeaveRequestsTable' | 'myTeamLeaveRequestsTable';
  tableId: string;
  ariaLabel: string;
  emptyText: string;
  searchPlaceholder: string;
  withEmployee: boolean;
  actions: (row: LeaveRequestRow) => RowMenuItem[];
  menuLabel: (row: LeaveRequestRow) => string;
  refetchRef: MutableRefObject<(() => void) | null>;
}

const getRowId = (row: LeaveRequestRow) => row.id;

/** A server-paged list of leave requests — mine, or my team's — newest first. */
export default function LeaveRequestsTable({ query, resultKey, tableId, ariaLabel, emptyText, searchPlaceholder, withEmployee, actions, menuLabel, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<LeaveRequestRow>(client, query, resultKey);
  const columns = useMemo(() => leaveRequestColumns({ t, withEmployee, actions, menuLabel }), [t, withEmployee, actions, menuLabel]);

  return (
    <DuncitTable<LeaveRequestRow>
      ariaLabel={ariaLabel}
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={emptyText}
      defaultSort={{ field: 'start_date', dir: 'desc' }}
      searchPlaceholder={searchPlaceholder}
      refetchRef={refetchRef}
    />
  );
}
