import { useQuery } from '@apollo/client/react';
import { Box, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { MEDIA_ASSET, type MediaAsset } from '../../media-library-page/queries';

type Thumb = Pick<MediaAsset, 'id' | 'name' | 'kind' | 'thumbnail_url'>;

const SIZE = 48;

/**
 * A Media Library image a banner uses, by its id: its thumbnail and name.
 * Read from the cache when the picker just wrote it there; an image removed
 * from the library since says so instead of breaking the row.
 */
export default function AssetById({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ mediaAsset: Thumb }>(MEDIA_ASSET, { variables: { id }, fetchPolicy: 'cache-first' });
  const asset = data?.mediaAsset;

  if (loading && !asset) return <Skeleton variant="rounded" width={SIZE} height={SIZE} aria-label={t('marketing.banners.loadingImage')} />;
  if (error || !asset) {
    return (
      <Typography variant="caption" color="text.secondary" data-testid={`asset-missing-${id}`}>
        {t('marketing.banners.imageUnavailable')}
      </Typography>
    );
  }
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }} data-testid={`asset-${id}`}>
      <Box
        component="img"
        src={asset.thumbnail_url}
        alt={t('marketing.mediaLibrary.thumbAlt', { vars: { name: asset.name } })}
        loading="lazy"
        sx={{ width: SIZE, height: SIZE, objectFit: 'contain', borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 }}
      />
      <Typography variant="body2" noWrap>
        {asset.name}
      </Typography>
    </Stack>
  );
}
