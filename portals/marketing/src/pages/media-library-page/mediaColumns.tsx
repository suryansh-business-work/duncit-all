import { Box } from '@mui/material';
import { dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { formatBytes } from '@duncit/media-picker';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { enumOptions } from '../social-accounts-page/copy';
import { KIND_COLOR, KIND_LABEL, SOURCE_LABEL } from './copy';
import type { MediaAsset, MediaAssetSource } from './queries';

const THUMB = 56;
const SOURCES: readonly MediaAssetSource[] = ['UPLOAD', 'LINK'];

/** The picture, small and lazy; the list never downloads a full-size original. */
export function AssetThumbCell({ asset, t, size = THUMB }: Readonly<{ asset: Pick<MediaAsset, 'name' | 'thumbnail_url' | 'url'>; t: Translate; size?: number }>) {
  return (
    <Box
      component="img"
      src={asset.thumbnail_url || asset.url}
      alt={t('marketing.mediaLibrary.thumbAlt', { vars: { name: asset.name } })}
      loading="lazy"
      sx={{ width: size, height: size, objectFit: 'contain', borderRadius: 1, display: 'block', bgcolor: 'action.hover' }}
    />
  );
}

/** Each image: the picture, its name and kind, its size, tags, where it came from, who added it and when. */
export function getMediaColumns(t: Translate): DuncitColumn<MediaAsset>[] {
  return [
    {
      field: 'thumbnail_url',
      headerName: t('marketing.mediaLibrary.colImage'),
      type: 'text',
      width: 90,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => <AssetThumbCell asset={row} t={t} />,
    },
    { field: 'name', headerName: t('marketing.mediaLibrary.colName'), type: 'text', flex: 1, minWidth: 200, filterable: false },
    {
      field: 'kind',
      headerName: t('marketing.mediaLibrary.colKind'),
      type: 'text',
      width: 140,
      filterable: false,
      cellRenderer: (row) => <StatusChip size="small" status={row.kind} colorMap={KIND_COLOR} label={t(KIND_LABEL[row.kind])} />,
      valueGetter: (row) => t(KIND_LABEL[row.kind]),
    },
    {
      field: 'width',
      headerName: t('marketing.mediaLibrary.colDimensions'),
      type: 'text',
      width: 140,
      sortable: false,
      filterable: false,
      valueGetter: (row) => t('marketing.mediaLibrary.dimensions', { vars: { width: String(row.width), height: String(row.height) } }),
    },
    {
      field: 'size_bytes',
      headerName: t('marketing.mediaLibrary.colSize'),
      type: 'number',
      width: 110,
      sortable: false,
      filterable: false,
      valueGetter: (row) => formatBytes(row.size_bytes),
    },
    {
      field: 'tags',
      headerName: t('marketing.mediaLibrary.colTags'),
      type: 'text',
      width: 200,
      sortable: false,
      filterable: false,
      valueGetter: (row) => (row.tags.length > 0 ? row.tags.join(', ') : EM_DASH),
    },
    {
      field: 'source',
      headerName: t('marketing.mediaLibrary.colSource'),
      type: 'enum',
      width: 140,
      sortable: false,
      options: enumOptions(SOURCES, SOURCE_LABEL, t),
      valueGetter: (row) => t(SOURCE_LABEL[row.source]),
    },
    { field: 'created_by_name', headerName: t('marketing.mediaLibrary.colAddedBy'), type: 'text', width: 160, sortable: false, filterable: false },
    dateColumn<MediaAsset>({ field: 'created_at', headerName: t('marketing.mediaLibrary.colAdded'), width: 170 }),
  ];
}
