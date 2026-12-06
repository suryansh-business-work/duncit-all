import { Stack, Typography } from '@mui/material';
import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { formatBytes } from '@duncit/media-picker';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import MediaThumb, { type MediaThumbKind } from '../../reels/studio/MediaThumb';
import { KIND_COLOR, KIND_LABEL } from '../copy';
import type { DriveFile, DriveKind } from '../queries';

const THUMB_KINDS: Partial<Record<DriveKind, MediaThumbKind>> = { FOLDER: 'FOLDER', VIDEO: 'VIDEO', IMAGE: 'IMAGE', AUDIO: 'AUDIO' };

/** The preview frame, or the icon of its kind; documents show their kind only. */
function NameCell({ file }: Readonly<{ file: DriveFile }>) {
  const thumb = THUMB_KINDS[file.kind];
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, height: '100%' }}>
      {thumb && <MediaThumb kind={thumb} src={file.thumbnail_url} size={40} />}
      <Typography variant="body2" noWrap>
        {file.name}
      </Typography>
    </Stack>
  );
}

/** Each file: its name with a preview, its kind, size, who owns it and when it last changed. */
export function getDriveColumns(t: Translate): DuncitColumn<DriveFile>[] {
  return [
    { field: 'name', headerName: t('marketing.googleDrive.colName'), type: 'text', flex: 1, minWidth: 260, cellRenderer: (row) => <NameCell file={row} /> },
    {
      field: 'kind',
      headerName: t('marketing.googleDrive.colKind'),
      type: 'text',
      width: 140,
      cellRenderer: (row) => <StatusChip size="small" status={row.kind} colorMap={KIND_COLOR} label={t(KIND_LABEL[row.kind])} />,
      valueGetter: (row) => t(KIND_LABEL[row.kind]),
    },
    {
      field: 'size_bytes',
      headerName: t('marketing.googleDrive.colSize'),
      type: 'number',
      width: 110,
      valueGetter: (row) => (row.kind === 'FOLDER' || row.size_bytes === 0 ? EM_DASH : formatBytes(row.size_bytes)),
    },
    { field: 'owners', headerName: t('marketing.googleDrive.colOwner'), type: 'text', width: 200, sortable: false, valueGetter: (row) => row.owners.join(', ') || EM_DASH },
    dateColumn<DriveFile>({ field: 'modified_at', headerName: t('marketing.googleDrive.colModified'), width: 180 }),
  ];
}
