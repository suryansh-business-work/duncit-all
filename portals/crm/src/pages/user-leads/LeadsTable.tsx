import { useMemo, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { DuncitTable, type TableFetch, type TableQuerySnapshot } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { buildLeadColumns } from './leads/leadColumns';
import type { LeadFacets, LeadRow } from './waLeads.gql';

interface Props {
  fetchRows: TableFetch<LeadRow>;
  refetchRef: MutableRefObject<(() => void) | null>;
  facets: LeadFacets | null;
  toolbarActions?: ReactNode;
  /** True when filters narrow the table, so an empty one says so. */
  filtered: boolean;
  onSelect: (rows: LeadRow[]) => void;
  clearRef: RefObject<(() => void) | null>;
  /** The query behind the table and how many leads match it; pass a stable callback. */
  onQueryChange: (snapshot: TableQuerySnapshot) => void;
  onRowClick: (id: string) => void;
  onEdit: (lead: LeadRow) => void;
  onDelete: (lead: LeadRow) => void;
}

const getLeadRowId = (lead: LeadRow) => lead.id;
const NEWEST_FIRST = { field: 'imported_at', dir: 'desc' } as const;

/** WhatsApp leads on @duncit/table: search, sorting, column filters, paging and ticks stay server-side (waUserLeads). */
export default function LeadsTable({
  fetchRows,
  refetchRef,
  facets,
  toolbarActions,
  filtered,
  onSelect,
  clearRef,
  onQueryChange,
  onRowClick,
  onEdit,
  onDelete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo(() => buildLeadColumns(t, { facets, onEdit, onDelete }), [t, facets, onEdit, onDelete]);
  const selection = useMemo(() => ({ onChange: onSelect, clearRef }), [onSelect, clearRef]);

  return (
    <DuncitTable<LeadRow>
      ariaLabel={t('shell.nav.whatsappLeads')}
      tableId="crm-user-leads"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getLeadRowId}
      onRowClick={(lead) => onRowClick(lead.id)}
      selection={selection}
      onQueryChange={onQueryChange}
      toolbarActions={toolbarActions}
      emptyText={filtered ? t('crmWaLeads.table.emptyFiltered') : t('crmWaLeads.table.empty')}
      defaultSort={NEWEST_FIRST}
      searchPlaceholder={t('crmWaLeads.table.search')}
      refetchRef={refetchRef}
    />
  );
}
