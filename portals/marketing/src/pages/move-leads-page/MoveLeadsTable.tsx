import { useMemo, type RefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, EM_DASH, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import type { CrmLeadType } from '../leads-page/queries';
import { CRM_LEADS_TO_MOVE, type CrmLeadToMove } from './queries';

type FormatDateTime = (value: Date) => string;

const getRowId = (row: CrmLeadToMove) => row.id;

/** Who the lead is, where, how far along, whose, and how good — the columns the server sorts by. */
export function getMoveLeadColumns(t: Translate, formatDateTime: FormatDateTime): DuncitColumn<CrmLeadToMove>[] {
  return [
    { field: 'name', headerName: t('marketing.moveLeads.colName'), type: 'text', flex: 1, minWidth: 200, filterable: false },
    {
      field: 'city',
      headerName: t('marketing.moveLeads.colCity'),
      type: 'text',
      width: 180,
      filterable: false,
      valueGetter: (row) => [row.area, row.city].filter(Boolean).join(', ') || EM_DASH,
    },
    { field: 'lead_status', headerName: t('marketing.moveLeads.colStatus'), type: 'text', width: 140, filterable: false },
    {
      field: 'assigned_to',
      headerName: t('marketing.moveLeads.colOwner'),
      type: 'text',
      width: 160,
      filterable: false,
      valueGetter: (row) => row.assigned_to || t('marketing.moveLeads.unassigned'),
    },
    {
      field: 'quality_score',
      headerName: t('marketing.moveLeads.colScore'),
      type: 'number',
      width: 110,
      filterable: false,
      valueGetter: (row) => (row.quality_score === null ? EM_DASH : String(Math.round(row.quality_score))),
    },
    dateColumn<CrmLeadToMove>({ field: 'created_at', headerName: t('marketing.moveLeads.colCreated'), hide: false, width: 170, filterable: false, formatDate: formatDateTime }),
  ];
}

interface Props {
  /** The lead type whose leads are listed. */
  from: CrmLeadType;
  /** The rows ticked on the page shown right now. */
  onSelect: (rows: CrmLeadToMove[]) => void;
  refetchRef: RefObject<(() => void) | null>;
  clearRef: RefObject<(() => void) | null>;
}

/** Every lead of the From type, server-paged and searchable, with a tick box on each row. */
export default function MoveLeadsTable({ from, onSelect, refetchRef, clearRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<CrmLeadToMove>(client, CRM_LEADS_TO_MOVE, 'crmLeadsToMove', { extraVariables: { entity_type: from } }, [from]);
  const columns = useMemo(() => getMoveLeadColumns(t, formatDateTime), [t, formatDateTime]);
  const selection = useMemo(() => ({ onChange: onSelect, clearRef }), [onSelect, clearRef]);

  return (
    <DuncitTable<CrmLeadToMove>
      ariaLabel={t('marketing.moveLeads.tableLabel')}
      tableId={`move-leads-${from}`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      selection={selection}
      refetchRef={refetchRef}
      emptyText={t('marketing.moveLeads.empty')}
      searchPlaceholder={t('marketing.moveLeads.search')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
    />
  );
}
