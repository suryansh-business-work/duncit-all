import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import FileThumb from '../../components/FileThumb';
import {
  MEDIA_KIND,
  MEDIA_SOURCE,
  MEDIA_STATUS,
  MEDIA_STORE,
  MEDIA_SURFACE,
  MEDIA_VISIBILITY,
  SCAN_RISK,
  vocabularyColors,
  vocabularyLabel,
  vocabularyOptions,
  type Translate,
  type Vocabulary,
} from '../../lib/labels';
import { isOpenPicture, type FileRow } from './queries';

interface FileColumnOptions {
  t: Translate;
  formatDateTime: (date: Date) => string;
}

type RowField = 'store' | 'kind' | 'status' | 'source' | 'surface' | 'visibility';

/** A filterable vocabulary column — the server matches the raw value, the grid shows the reader's word. */
function vocabularyColumn(
  field: RowField,
  headerName: string,
  vocabulary: Readonly<Record<string, Vocabulary>>,
  t: Translate,
  chip: boolean,
): DuncitColumn<FileRow> {
  const colors = vocabularyColors(vocabulary);
  return {
    field,
    headerName,
    type: 'enum',
    options: vocabularyOptions(vocabulary, t),
    width: 130,
    valueGetter: (row) => vocabularyLabel(vocabulary, row[field], t),
    cellRenderer: chip
      ? (row) => <StatusChip status={row[field]} colorMap={colors} label={vocabularyLabel(vocabulary, row[field], t)} />
      : undefined,
  };
}

const RISK_COLORS = vocabularyColors(SCAN_RISK);

const renderThumb = (row: FileRow) => <FileThumb kind={row.kind} url={row.url} size={4} showImage={isOpenPicture(row)} />;

/**
 * Every recorded file as the Table view lists it. Sort and filter flags follow
 * what the server's table config answers: a column it cannot order or match on
 * says so instead of failing.
 */
export function buildFileColumns({ t, formatDateTime }: FileColumnOptions): DuncitColumn<FileRow>[] {
  return [
    {
      field: 'preview',
      headerName: t('uploads.files.columnPreview'),
      type: 'actions',
      width: 80,
      valueGetter: () => '',
      cellRenderer: renderThumb,
    },
    { field: 'file_name', headerName: t('uploads.files.columnName'), type: 'text', flex: 1, minWidth: 220 },
    vocabularyColumn('store', t('uploads.files.columnStore'), MEDIA_STORE, t, true),
    vocabularyColumn('visibility', t('uploads.files.columnVisibility'), MEDIA_VISIBILITY, t, true),
    vocabularyColumn('kind', t('uploads.files.columnKind'), MEDIA_KIND, t, false),
    {
      field: 'size_bytes',
      headerName: t('uploads.files.columnSize'),
      type: 'number',
      width: 110,
      valueGetter: (row) => formatBytes(row.size_bytes),
    },
    { field: 'folder', headerName: t('uploads.files.columnFolder'), type: 'text', minWidth: 200 },
    {
      field: 'uploaded_by',
      headerName: t('uploads.files.columnUploadedBy'),
      type: 'text',
      minWidth: 160,
      sortable: false,
      valueGetter: (row) => row.uploaded_by?.name || t('uploads.common.unknown'),
    },
    vocabularyColumn('surface', t('uploads.files.columnSurface'), MEDIA_SURFACE, t, false),
    {
      field: 'origin',
      headerName: t('uploads.files.columnOrigin'),
      type: 'text',
      minWidth: 160,
      valueGetter: (row) => row.origin || EM_DASH,
    },
    vocabularyColumn('source', t('uploads.files.columnSource'), MEDIA_SOURCE, t, false),
    dateColumn<FileRow>({ field: 'created_at', headerName: t('uploads.files.columnCreated'), hide: false, width: 180, formatDate: formatDateTime }),
    vocabularyColumn('status', t('uploads.files.columnStatus'), MEDIA_STATUS, t, true),
    {
      field: 'scan',
      headerName: t('uploads.files.columnRisk'),
      type: 'text',
      width: 130,
      sortable: false,
      filterable: false,
      valueGetter: (row) => (row.scan ? vocabularyLabel(SCAN_RISK, row.scan.risk, t) : t('uploads.audit.notScanned')),
      cellRenderer: (row) =>
        row.scan ? (
          <StatusChip status={row.scan.risk} colorMap={RISK_COLORS} label={vocabularyLabel(SCAN_RISK, row.scan.risk, t)} variant="outlined" />
        ) : (
          t('uploads.audit.notScanned')
        ),
    },
  ];
}
