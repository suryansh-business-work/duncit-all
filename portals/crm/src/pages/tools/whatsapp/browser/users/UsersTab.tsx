import { useCallback, useMemo, useState, type RefObject } from 'react';
import { Alert, Stack } from '@mui/material';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTable } from '@duncit/table';
import { useWaTableFetch } from '../../../../../components/wa-shared/useWaTableFetch';
import type { WaAccount } from '../../../../../components/wa-shared/waAccounts.gql';
import AddToLeadsDialog from '../AddToLeadsDialog';
import { WA_CONTACTS, type ContactRow } from '../browser.gql';
import PersonDrawer from '../person/PersonDrawer';
import BulkBar from './BulkBar';
import { buildContactColumns } from './contactColumns';
import QuickFilterBar from './QuickFilterBar';
import type { ContactFacetsState } from '../useContactFacets';
import type { QuickFilters } from './quickFilters';
import { useContactSelection } from './useContactSelection';

const getRowId = (row: ContactRow) => row.id;

interface Props {
  quick: QuickFilters;
  facets: ContactFacetsState;
  accounts: readonly WaAccount[];
  refetchRef: RefObject<(() => void) | null>;
}

/** Everyone extracted from WhatsApp: filter, select, add to leads, or open one person. */
export default function UsersTab({ quick, facets: facetsState, accounts, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { facets, error: facetsError, refetch } = facetsState;
  const fetchRows = useWaTableFetch<ContactRow>(WA_CONTACTS, 'waContacts', quick.scope);
  const selection = useContactSelection(quick.scope);
  const columns = useMemo(() => buildContactColumns(t, facets?.countries ?? [], accounts), [t, facets, accounts]);
  const openRow = useCallback((row: ContactRow) => setOpenId(row.id), []);

  const added = useCallback(() => {
    refetchRef.current?.();
    fireAndForget(refetch(), logs.portal.crm, 'UsersTab', 'refetchFacets');
  }, [refetch, refetchRef]);
  const bulkAdded = () => {
    added();
    selection.clear();
  };

  return (
    <Stack spacing={1.5}>
      <QuickFilterBar quick={quick} facets={facets} />
      {facetsError ? <Alert severity="warning">{t('crmWaGen.filters.failed')}</Alert> : null}
      <BulkBar selection={selection} onAdd={() => setAdding(true)} />
      <DuncitTable<ContactRow>
        tableId="crm-wa-contacts"
        ariaLabel={t('crmWaGen.users.table')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        externalFilters={quick.externalFilters}
        selection={selection.tableSelection}
        onQueryChange={selection.onQueryChange}
        onRowClick={openRow}
        refetchRef={refetchRef}
        searchPlaceholder={t('crmWaGen.users.search')}
        emptyText={t('crmWaGen.users.empty')}
      />
      {adding ? <AddToLeadsDialog selection={selection.selection} count={selection.count} onClose={() => setAdding(false)} onAdded={bulkAdded} /> : null}
      <PersonDrawer id={openId} onClose={() => setOpenId(null)} onAdded={added} />
    </Stack>
  );
}
