import { useMemo, type MutableRefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitTable, useApolloTableFetch, type TableFilterValue } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { buildFileColumns } from './fileColumns';
import { UPLOADED_FILES_TABLE, type FileRow } from './queries';
import type { StoreFilter } from './useFilesParams';

interface FilesTableProps {
  store: StoreFilter;
  onOpen: (row: FileRow) => void;
  /** Filled with a refetch, so a delete or rescan in the drawer shows in the grid. */
  refetchRef: MutableRefObject<(() => void) | null>;
}

const getRowId = (row: FileRow) => row.id;

/**
 * The Table view: every recorded file, newest first. Paging, sorting, search
 * and the store / kind / status / source / surface filters all run on the
 * server; the page's store filter rides along as a pinned filter.
 */
export default function FilesTable({ store, onOpen, refetchRef }: Readonly<FilesTableProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<FileRow>(client, UPLOADED_FILES_TABLE, 'uploadedFilesTable');
  const columns = useMemo(() => buildFileColumns({ t, formatDateTime }), [t, formatDateTime]);
  const externalFilters = useMemo<TableFilterValue[]>(
    () => (store === 'ALL' ? [] : [{ field: 'store', op: 'eq', value: store }]),
    [store],
  );

  return (
    <DuncitTable<FileRow>
      tableId="uploads-files"
      ariaLabel={t('uploads.files.tableLabel')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      onRowClick={onOpen}
      refetchRef={refetchRef}
      externalFilters={externalFilters}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      searchPlaceholder={t('uploads.files.search')}
      emptyText={t('uploads.files.empty')}
    />
  );
}
