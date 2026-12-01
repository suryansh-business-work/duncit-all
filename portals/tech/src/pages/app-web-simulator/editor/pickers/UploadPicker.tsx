import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { fileSize } from '../../shared/format';
import { PICK_UPLOADS_TABLE, type UploadRow } from '../queries';
import { pickColumn } from './pickColumn';

interface Props {
  /** Sounds or pictures. */
  kind: 'AUDIO' | 'IMAGE';
  busy: boolean;
  onPick: (file: UploadRow) => void;
}

const getRowId = (row: UploadRow) => row.id;

const nameOf = (row: UploadRow) => row.file_name;

const NONE: readonly string[] = [];

const columnsFor = (t: Translate): DuncitColumn<UploadRow>[] => [
  { field: 'file_name', headerName: t('shell.common.name'), type: 'text', flex: 2, minWidth: 200 },
  { field: 'mime_type', headerName: t('simulatorEditor.pick.type'), type: 'text', sortable: false, width: 140 },
  { field: 'size_bytes', headerName: t('simulatorEditor.pick.size'), type: 'number', filterable: false, width: 110, valueGetter: (row) => fileSize(row.size_bytes) },
  { field: 'created_at', headerName: t('simulatorEditor.pick.uploaded'), type: 'date', width: 180, valueGetter: (row) => formatDateTime(row.created_at) },
];

/**
 * Files in Uploads that everybody may open: a private file belongs to whoever
 * uploaded it. The server decides again, and refuses a person who may not read
 * Uploads; the table then says so.
 */
export default function UploadPicker({ kind, busy, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const extraFilters = useMemo(
    () => [
      { field: 'kind', op: 'eq' as const, value: kind },
      { field: 'status', op: 'eq' as const, value: 'ACTIVE' },
      { field: 'visibility', op: 'eq' as const, value: 'PUBLIC' },
    ],
    [kind],
  );
  const fetchRows = useApolloTableFetch<UploadRow>(client, PICK_UPLOADS_TABLE, 'uploadedFilesTable', { extraFilters }, [extraFilters]);
  const columns = useMemo(() => [...columnsFor(t), pickColumn<UploadRow>(t, { nameOf, onPick, picked: NONE, busy })], [busy, onPick, t]);
  return (
    <DuncitTable<UploadRow>
      ariaLabel={t('simulatorEditor.pick.uploads')}
      tableId="tech-simulator-pick-uploads"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
      defaultPageSize={10}
      emptyText={t('simulatorEditor.pick.noUploads')}
      searchPlaceholder={t('simulatorEditor.pick.searchUploads')}
    />
  );
}
