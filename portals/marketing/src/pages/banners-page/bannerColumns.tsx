import { Box, Stack, Typography } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { enumOptions } from '../social-accounts-page/copy';
import { BANNER_SIZES, ENGINE_COLOR, ENGINE_LABEL, SIZE_LABEL } from './copy';
import type { PodBannerEngine, PodBannerRow } from './queries';

const THUMB = 56;
const ENGINES: readonly PodBannerEngine[] = ['TEMPLATE', 'CUSTOM'];

function PodCell({ row }: Readonly<{ row: PodBannerRow }>) {
  return (
    <Stack sx={{ minWidth: 0, justifyContent: 'center', height: '100%' }}>
      <Typography variant="body2" noWrap>
        {row.pod_title}
      </Typography>
      <Typography variant="caption" color="text.secondary" noWrap>
        {[row.club_name, row.city_name].filter(Boolean).join(' · ')}
      </Typography>
    </Stack>
  );
}

/** Each banner: the picture, its name, the pod it is for, its size, how it was designed, who made it and when. */
export function getBannerColumns(t: Translate): DuncitColumn<PodBannerRow>[] {
  return [
    {
      field: 'image_url',
      headerName: t('marketing.banners.colImage'),
      type: 'text',
      width: 90,
      sortable: false,
      filterable: false,
      cellRenderer: (row) => (
        <Box
          component="img"
          src={row.image_url}
          alt={t('marketing.banners.imageAlt', { vars: { name: row.name } })}
          loading="lazy"
          sx={{ width: THUMB, height: THUMB, objectFit: 'contain', borderRadius: 1, display: 'block', bgcolor: 'action.hover' }}
        />
      ),
    },
    { field: 'name', headerName: t('marketing.banners.colName'), type: 'text', flex: 1, minWidth: 180, filterable: false },
    {
      field: 'pod_title',
      headerName: t('marketing.banners.colPod'),
      type: 'text',
      flex: 1,
      minWidth: 200,
      filterable: false,
      cellRenderer: (row) => <PodCell row={row} />,
      valueGetter: (row) => row.pod_title,
    },
    {
      field: 'size',
      headerName: t('marketing.banners.colSize'),
      type: 'enum',
      width: 190,
      options: enumOptions(BANNER_SIZES, SIZE_LABEL, t),
      valueGetter: (row) => t(SIZE_LABEL[row.size]),
    },
    {
      field: 'engine',
      headerName: t('marketing.banners.colEngine'),
      type: 'enum',
      width: 150,
      options: enumOptions(ENGINES, ENGINE_LABEL, t),
      cellRenderer: (row) => <StatusChip size="small" status={row.engine} colorMap={ENGINE_COLOR} label={t(ENGINE_LABEL[row.engine])} />,
      valueGetter: (row) => t(ENGINE_LABEL[row.engine]),
    },
    { field: 'created_by_name', headerName: t('marketing.banners.colMadeBy'), type: 'text', width: 160, sortable: false, filterable: false },
    dateColumn<PodBannerRow>({ field: 'created_at', headerName: t('marketing.banners.colMade'), width: 170 }),
  ];
}
