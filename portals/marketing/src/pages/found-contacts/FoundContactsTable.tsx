import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { getFoundColumns } from './columns';
import { AUDIENCE_CONTACTS_TABLE } from './queries';
import type { FoundContact } from './types';

const getRowId = (row: FoundContact) => row.id;

interface Props {
  listId: string;
  /** Changes when the mapping was looked up again, so the table asks again. */
  version: string;
}

/** Every contact the mapping found for one saved list. */
export default function FoundContactsTable({ listId, version }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const { formatDateTime } = useDateFormat();
  const fetchRows = useApolloTableFetch<FoundContact>(client, AUDIENCE_CONTACTS_TABLE, 'audienceContactsTable', { extraVariables: { list_id: listId } }, [listId, version]);
  const columns = useMemo(() => getFoundColumns(t, formatDateTime), [t, formatDateTime]);
  return (
    <DuncitTable<FoundContact>
      ariaLabel={t('marketing.foundContacts.tableTitle')}
      tableId="marketing-found-contacts"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.foundContacts.tableEmpty')}
      searchPlaceholder={t('marketing.foundContacts.tableSearch')}
      defaultSort={{ field: 'found_at', dir: 'desc' }}
    />
  );
}
