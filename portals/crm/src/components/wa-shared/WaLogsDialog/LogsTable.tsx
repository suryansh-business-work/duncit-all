import { useMemo, type ReactNode, type RefObject } from 'react';
import { DuncitTable, type TableFilterValue } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { useWaTableFetch } from '../useWaTableFetch';
import { WA_GATEWAY_LOGS, type WaGatewayLogRow } from '../waOps.gql';
import { buildLogColumns } from './logColumns';

export type LogView = 'open' | 'handled' | 'all';

const VIEW_FILTERS: Readonly<Record<LogView, readonly TableFilterValue[]>> = {
  open: [{ field: 'is_open', op: 'is_true' }],
  handled: [{ field: 'is_open', op: 'is_false' }],
  all: [],
};
const NEWEST_FIRST = { field: 'last_at', dir: 'desc' } as const;
const getRowId = (log: WaGatewayLogRow) => log.id;

interface Props {
  view: LogView;
  toolbarActions: ReactNode;
  onSelect: (rows: WaGatewayLogRow[]) => void;
  onOpen: (log: WaGatewayLogRow) => void;
  refetchRef: RefObject<(() => void) | null>;
  updateRowRef: RefObject<((log: WaGatewayLogRow) => void) | null>;
  clearRef: RefObject<(() => void) | null>;
}

/** Every gateway log, newest first, with a tick box on each row. */
export default function LogsTable({ view, toolbarActions, onSelect, onOpen, refetchRef, updateRowRef, clearRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const fetchRows = useWaTableFetch<WaGatewayLogRow>(WA_GATEWAY_LOGS, 'waGatewayLogs');
  const columns = useMemo(() => buildLogColumns(t), [t]);
  const selection = useMemo(() => ({ onChange: onSelect, clearRef }), [onSelect, clearRef]);
  return (
    <DuncitTable<WaGatewayLogRow>
      tableId="crm-wa-gateway-logs"
      ariaLabel={t('crmWaGen.logs.table')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      externalFilters={VIEW_FILTERS[view]}
      selection={selection}
      onRowClick={onOpen}
      refetchRef={refetchRef}
      updateRowRef={updateRowRef}
      toolbarActions={toolbarActions}
      defaultSort={NEWEST_FIRST}
      searchPlaceholder={t('crmWaGen.logs.search')}
      emptyText={t('crmWaGen.logs.empty')}
    />
  );
}
