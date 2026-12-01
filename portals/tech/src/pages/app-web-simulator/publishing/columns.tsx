import { EM_DASH, type DuncitColumn, type Translate } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import { formatDateTime } from '@duncit/app-settings';
import { clock } from '../shared/format';
import { labelOf, optionsOf } from '../shared/labels';
import { LANGUAGE_KEY } from '../studio/options';
import { PUBLICATION_STATUS_COLOR, PUBLICATION_STATUS_KEY, TARGET_KEY } from './labels';
import type { PublicationRow } from './queries';

/** Only what the server can sort and filter on is offered to sort and filter. */
export function buildPublicationColumns(t: Translate): DuncitColumn<PublicationRow>[] {
  return [
    { field: 'title', headerName: t('shell.common.title'), flex: 1, minWidth: 220, type: 'text' },
    {
      field: 'target',
      headerName: t('simulatorStudio.publish.target'),
      width: 190,
      type: 'enum',
      options: optionsOf(TARGET_KEY, t),
      valueGetter: (row) => labelOf(TARGET_KEY, row.target, t),
    },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      width: 220,
      type: 'enum',
      options: optionsOf(PUBLICATION_STATUS_KEY, t),
      cellRenderer: (row) => (
        <StatusChip status={row.status} colorMap={PUBLICATION_STATUS_COLOR} label={labelOf(PUBLICATION_STATUS_KEY, row.status, t)} />
      ),
    },
    {
      field: 'language',
      headerName: t('simulatorStudio.options.language'),
      width: 120,
      type: 'enum',
      options: optionsOf(LANGUAGE_KEY, t),
      sortable: false,
      valueGetter: (row) => labelOf(LANGUAGE_KEY, row.language, t),
    },
    {
      field: 'audience',
      headerName: t('simulatorStudio.publish.audience'),
      width: 140,
      type: 'text',
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.audience || EM_DASH,
    },
    { field: 'version', headerName: t('simulatorStudio.scenarios.version'), width: 100, type: 'number', filterable: false },
    {
      field: 'duration_ms',
      headerName: t('simulatorStudio.recordings.length'),
      width: 110,
      type: 'number',
      sortable: false,
      filterable: false,
      valueGetter: (row) => clock(row.duration_ms),
    },
    {
      field: 'requested_by_name',
      headerName: t('simulatorStudio.publish.requestedBy'),
      width: 160,
      type: 'text',
      sortable: false,
      filterable: false,
    },
    {
      field: 'created_at',
      headerName: t('shell.common.created'),
      width: 180,
      type: 'date',
      valueGetter: (row) => formatDateTime(row.created_at),
    },
    {
      field: 'published_at',
      headerName: t('simulatorStudio.publish.publishedAt'),
      width: 180,
      type: 'date',
      filterable: false,
      valueGetter: (row) => (row.published_at ? formatDateTime(row.published_at) : EM_DASH),
    },
  ];
}
