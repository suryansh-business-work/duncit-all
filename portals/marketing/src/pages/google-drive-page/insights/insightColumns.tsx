import { Link, Stack } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import { formatBytes } from '@duncit/media-picker';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { KIND_COLOR, KIND_LABEL } from '../copy';
import type { DriveDuplicateGroup, DriveKindStat } from '../queries';

/** Files and bytes per kind. */
export function getKindColumns(t: Translate): DuncitColumn<DriveKindStat>[] {
  return [
    {
      field: 'kind',
      headerName: t('marketing.googleDrive.colKind'),
      type: 'text',
      flex: 1,
      cellRenderer: (row) => <StatusChip size="small" status={row.kind} colorMap={KIND_COLOR} label={t(KIND_LABEL[row.kind])} />,
      valueGetter: (row) => t(KIND_LABEL[row.kind]),
    },
    { field: 'count', headerName: t('marketing.googleDrive.colFiles'), type: 'number', width: 140 },
    { field: 'bytes', headerName: t('marketing.googleDrive.colSize'), type: 'number', width: 160, valueGetter: (row) => formatBytes(row.bytes) },
  ];
}

/** Each set of byte-identical copies: how many, how big, the space the extra copies take, and links to each. */
export function getDuplicateColumns(t: Translate): DuncitColumn<DriveDuplicateGroup>[] {
  return [
    {
      field: 'files',
      headerName: t('marketing.googleDrive.colCopies'),
      type: 'text',
      flex: 1,
      minWidth: 280,
      sortable: false,
      filterable: false,
      valueGetter: (row) => row.files.map((file) => file.name).join(', '),
      cellRenderer: (row) => (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', height: '100%' }}>
          {row.files.map((file) => (
            <Link key={file.id} href={file.web_view_link} target="_blank" rel="noopener noreferrer" variant="body2">
              {file.name}
            </Link>
          ))}
        </Stack>
      ),
    },
    { field: 'count', headerName: t('marketing.googleDrive.colCount'), type: 'number', width: 110 },
    { field: 'size_bytes', headerName: t('marketing.googleDrive.colEach'), type: 'number', width: 130, valueGetter: (row) => formatBytes(row.size_bytes) },
    { field: 'wasted_bytes', headerName: t('marketing.googleDrive.colWasted'), type: 'number', width: 140, valueGetter: (row) => formatBytes(row.wasted_bytes) },
  ];
}
