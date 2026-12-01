import { useCallback, useMemo, type MutableRefObject } from 'react';
import { useNavigate } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import { sessionPath } from '../../shared/paths';
import { sessionColumns } from './columns';
import { SIMULATOR_SESSIONS_TABLE, type SessionRow } from './queries';
import { useCloseSession } from './useCloseSession';

const getRowId = (row: SessionRow) => row.id;

interface Props {
  /** Filled by the table, so a session closed above it can reload it. */
  refetchRef: MutableRefObject<(() => void) | null>;
}

/** Every session, with filtering, sorting and paging on the server. */
export default function SessionsTable({ refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const { can } = useSimulatorAccess();
  const canClose = can('simulator.launch');
  const close = useCloseSession();
  const fetchRows = useApolloTableFetch<SessionRow>(client, SIMULATOR_SESSIONS_TABLE, 'simulatorSessionsTable');

  const onOpen = useCallback((row: SessionRow) => navigate(sessionPath(row.id)), [navigate]);
  const onClose = useCallback(
    async (row: SessionRow) => {
      if (await close(row.id)) refetchRef.current?.();
    },
    [close, refetchRef],
  );
  const columns = useMemo(() => sessionColumns(t, { canClose, onOpen, onClose }), [t, canClose, onOpen, onClose]);

  return (
    <DuncitTable<SessionRow>
      ariaLabel={t('simulator.session.historyTitle')}
      tableId="tech-simulator-sessions"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      refetchRef={refetchRef}
      emptyText={t('simulator.session.historyEmpty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('simulator.session.searchHint')}
    />
  );
}
