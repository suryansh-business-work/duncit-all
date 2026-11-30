import { useMemo, type RefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, EM_DASH, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation, type Translate } from '@duncit/shell';
import { CRM_LEADS_TO_MOVE, type CrmLeadToMove } from '../../../api/leadMove.gql';
import type { CrmLeadEntityType } from '../../../api/crm.types';

const getRowId = (row: CrmLeadToMove) => row.id;
const NEWEST_FIRST = { field: 'created_at', dir: 'desc' } as const;

/** Who the lead is, where, how far along, whose, and how good — the columns the server sorts by. */
function buildColumns(t: Translate): DuncitColumn<CrmLeadToMove>[] {
  return [
    { field: 'name', headerName: t('crm.moveLeads.colName'), type: 'text', flex: 1, minWidth: 200, filterable: false },
    {
      field: 'city',
      headerName: t('crm.moveLeads.colCity'),
      type: 'text',
      width: 180,
      filterable: false,
      valueGetter: (row) => [row.area, row.city].filter(Boolean).join(', ') || EM_DASH,
    },
    { field: 'lead_status', headerName: t('crm.moveLeads.colStatus'), type: 'text', width: 140, filterable: false },
    {
      field: 'assigned_to',
      headerName: t('crm.moveLeads.colOwner'),
      type: 'text',
      width: 160,
      filterable: false,
      valueGetter: (row) => row.assigned_to || t('crm.moveLeads.unassigned'),
    },
    {
      field: 'quality_score',
      headerName: t('crm.moveLeads.colScore'),
      type: 'number',
      width: 110,
      filterable: false,
      valueGetter: (row) => (typeof row.quality_score === 'number' ? String(Math.round(row.quality_score)) : EM_DASH),
    },
    dateColumn<CrmLeadToMove>({ headerName: t('crm.moveLeads.colCreated'), hide: false, width: 170, filterable: false }),
  ];
}

interface Props {
  /** The lead type whose leads are listed. */
  from: CrmLeadEntityType;
  /** The rows ticked on the page shown right now. */
  onSelect: (rows: CrmLeadToMove[]) => void;
  refetchRef: RefObject<(() => void) | null>;
  clearRef: RefObject<(() => void) | null>;
}

/** Every lead of the From type, server-paged and searchable, with a tick box on each row. */
export default function MoveLeadsTable({ from, onSelect, refetchRef, clearRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<CrmLeadToMove>(client, CRM_LEADS_TO_MOVE, 'crmLeadsToMove', { extraVariables: { entity_type: from } }, [from]);
  const columns = useMemo(() => buildColumns(t), [t]);
  const selection = useMemo(() => ({ onChange: onSelect, clearRef }), [onSelect, clearRef]);

  return (
    <DuncitTable<CrmLeadToMove>
      ariaLabel={t('crm.moveLeads.tableLabel')}
      tableId={`crm-move-leads-${from}`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      selection={selection}
      refetchRef={refetchRef}
      emptyText={t('crm.moveLeads.empty')}
      searchPlaceholder={t('crm.moveLeads.search')}
      defaultSort={NEWEST_FIRST}
    />
  );
}
