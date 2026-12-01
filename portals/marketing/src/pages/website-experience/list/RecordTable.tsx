import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { useNavigate } from 'react-router';
import { fireAndForget, logs } from '@duncit/logs';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import ScheduleDialog from '../lifecycle/ScheduleDialog';
import { actionsFor, type Action } from '../lifecycle/actions';
import { useLifecycle } from '../lifecycle/useLifecycle';
import { recordPath } from '../paths';
import type { ExperienceRecord, ExperienceSystem } from '../system';
import type { Permissions } from '../useExperience';
import { menuColumn, type ColumnContext, type ListRow } from './record-columns';

interface Props<R extends ListRow> {
  system: ExperienceSystem;
  /** The table's query, and the server's name of it. */
  query: DocumentNode;
  resultKey: string;
  label: string;
  emptyText: string;
  searchPlaceholder: string;
  /** The columns of one system; kept between renders. */
  columnsOf: (context: ColumnContext) => DuncitColumn<R>[];
  can: Permissions['can'];
}

const getRowId = (row: ListRow) => row.id;

/** Every record of a system, with what can be done to each from its row. */
export default function RecordTable<R extends ListRow>({ system, query, resultKey, label, emptyText, searchPlaceholder, columnsOf, can }: Readonly<Props<R>>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const navigate = useNavigate();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const refetchRef = useRef<(() => void) | null>(null);
  const refresh = useCallback(() => refetchRef.current?.(), []);
  const lifecycle = useLifecycle({ system, onDone: refresh, onReload: refresh });
  const { run } = lifecycle;
  const fetchRows = useApolloTableFetch<R>(client, query, resultKey);
  const { path, permissions } = system;

  const columns = useMemo(
    () => [
      ...columnsOf({ t, formatDateTime, path }),
      menuColumn<R>({
        t,
        offered: (row) => actionsFor(row, permissions, can),
        run: (action: Action, row: ExperienceRecord) => fireAndForget(run(action, row), logs.portal.marketing, system.id, action),
      }),
    ],
    [can, columnsOf, formatDateTime, path, permissions, run, system.id, t],
  );
  const open = useCallback((row: R) => navigate(recordPath(path, row.id)), [navigate, path]);

  return (
    <>
      <DuncitTable<R>
        ariaLabel={label}
        tableId={system.id}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={open}
        refetchRef={refetchRef}
        emptyText={emptyText}
        searchPlaceholder={searchPlaceholder}
        defaultSort={{ field: 'updated_at', dir: 'desc' }}
      />
      <ScheduleDialog system={system} lifecycle={lifecycle} />
    </>
  );
}
