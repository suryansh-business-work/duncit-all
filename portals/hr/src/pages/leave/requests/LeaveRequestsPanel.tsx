import { useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { HR_LEAVE_REQUESTS_TABLE, type LeaveRequestRow } from '../queries';
import LeaveDecisionDialog, { type LeaveDecision } from './LeaveDecisionDialog';
import { getRequestColumns } from './request-columns';

const getRowId = (row: LeaveRequestRow) => row.id;

/**
 * Every leave request, newest first. A reporting manager decides their team's
 * in the Employee console; HR decides the ones routed to it and can decide or
 * cancel any request here.
 */
export default function LeaveRequestsPanel() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const updateRowRef = useRef<((row: LeaveRequestRow) => void) | null>(null);
  const [decision, setDecision] = useState<LeaveDecision | null>(null);
  const fetchRows = useApolloTableFetch<LeaveRequestRow>(client, HR_LEAVE_REQUESTS_TABLE, 'hrLeaveRequestsTable');
  const columns = useMemo(() => getRequestColumns(t, formatDay, (kind, row) => setDecision({ kind, row })), [t]);
  return (
    <>
      <DuncitTable<LeaveRequestRow>
        ariaLabel={t('hrOps.leave.requestsTitle')}
        tableId="hr-leave-requests"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('hrOps.leave.requestsEmpty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('hrOps.leave.requestsSearch')}
        updateRowRef={updateRowRef}
      />
      <LeaveDecisionDialog decision={decision} onClose={() => setDecision(null)} onChanged={(row) => updateRowRef.current?.(row)} />
    </>
  );
}
