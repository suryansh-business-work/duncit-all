import { Chip } from '@mui/material';
import type { Translate } from '@duncit/shell';
import { actionsColumn, type DuncitColumn } from '@duncit/table';
import { formatBytes } from '@duncit/utils';
import { formatClock, formatCount } from '../../lib/format';
import { portalName } from '../../lib/learning';
import RowExtras, { type RowExtrasHandlers } from './RowExtras';
import type { LearningVideoRow } from './types';

export interface UploadColumnHandlers extends RowExtrasHandlers {
  onEdit: (row: LearningVideoRow) => void;
  onDelete: (row: LearningVideoRow) => void;
}

const EMPTY = '\u2014';

/** A number column: the cell shows the figure with the reader's grouping; when it sorts, the table sends `field` as the sort. */
const countColumn = (field: keyof LearningVideoRow & string, headerName: string, width: number, sortable: boolean): DuncitColumn<LearningVideoRow> => ({
  field,
  headerName,
  type: 'number',
  width,
  sortable,
  filterable: false,
  valueGetter: (row) => formatCount(Number(row[field])),
});

/**
 * The video table's columns. The two filters above the table (console and
 * status) are the server's own arguments, so no column filters; Views, Likes
 * and Comments sort so the managers see what lands and what does not.
 */
export function uploadColumns(t: Translate, handlers: UploadColumnHandlers, formatWhen: (iso: string) => string, pin = false): DuncitColumn<LearningVideoRow>[] {
  const language = (row: LearningVideoRow) => t(row.language === 'hi' ? 'learning.uploads.languageHindi' : 'learning.uploads.languageEnglish');
  const status = (row: LearningVideoRow) => t(row.status === 'PUBLISHED' ? 'learning.uploads.statusPublished' : 'learning.uploads.statusDraft');
  const plain = (field: string, headerName: string, minWidth: number, valueGetter: DuncitColumn<LearningVideoRow>['valueGetter']): DuncitColumn<LearningVideoRow> => ({
    field,
    headerName,
    type: 'text',
    minWidth,
    flex: 1,
    sortable: false,
    filterable: false,
    valueGetter,
  });
  return [
    { field: 'title', headerName: t('learning.uploads.colTitle'), type: 'text', flex: 1.8, minWidth: 260, sortable: true, filterable: false, pinned: pin ? 'left' : undefined },
    plain('portal', t('learning.uploads.colPortal'), 140, (row) => (row.portal ? portalName(t, { portal: row.portal }) : EMPTY)),
    plain('playlist', t('learning.uploads.colPlaylist'), 150, (row) => row.playlist ?? EMPTY),
    {
      field: 'language',
      headerName: t('learning.uploads.colLanguage'),
      type: 'text',
      width: 120,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <Chip size="small" variant="outlined" label={language(row)} />,
      valueGetter: language,
    },
    plain('pair_key', t('learning.uploads.colPairKey'), 120, (row) => row.pair_key ?? EMPTY),
    {
      field: 'status',
      headerName: t('learning.uploads.colStatus'),
      type: 'text',
      width: 130,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <Chip size="small" label={status(row)} color={row.status === 'PUBLISHED' ? 'success' : 'default'} />,
      valueGetter: status,
    },
    {
      field: 'duration_sec',
      headerName: t('learning.uploads.colDuration'),
      type: 'number',
      width: 100,
      sortable: true,
      filterable: false,
      valueGetter: (row) => formatClock(row.duration_sec),
    },
    {
      field: 'size_bytes',
      headerName: t('learning.uploads.colSize'),
      type: 'number',
      width: 110,
      sortable: true,
      filterable: false,
      valueGetter: (row) => (row.size_bytes ? formatBytes(row.size_bytes) : t('learning.video.sizeUnknown')),
    },
    countColumn('view_count', t('learning.uploads.colViews'), 100, true),
    countColumn('like_count', t('learning.uploads.colLikes'), 100, true),
    countColumn('comment_count', t('learning.uploads.colComments'), 120, true),
    countColumn('completions', t('learning.uploads.colCompletions'), 120, false),
    {
      field: 'updated_at',
      headerName: t('learning.uploads.colUpdated'),
      type: 'text',
      minWidth: 160,
      flex: 1,
      sortable: true,
      filterable: false,
      valueGetter: (row) => formatWhen(row.updated_at),
    },
    {
      ...actionsColumn<LearningVideoRow>({
      headerName: t('learning.uploads.colActions'),
      width: 200,
      onEdit: handlers.onEdit,
      onDelete: handlers.onDelete,
      edit: { ariaLabel: (row) => t('learning.uploads.rowEdit', { vars: { title: row.title } }) },
      delete: { ariaLabel: (row) => t('learning.uploads.rowDelete', { vars: { title: row.title } }) },
      renderExtra: (row) => <RowExtras row={row} onOpen={handlers.onOpen} onToggle={handlers.onToggle} onDownload={handlers.onDownload} />,
      }),
      pinned: pin ? 'right' : undefined,
    },
  ];
}
