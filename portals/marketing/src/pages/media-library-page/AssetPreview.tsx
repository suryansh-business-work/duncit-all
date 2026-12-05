import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { familyOf } from './copy';
import type { MediaAsset } from './queries';

/** One file, large: a picture shown, a video or a sound file played with the browser's own controls. */
export default function AssetPreview({ asset }: Readonly<{ asset: Pick<MediaAsset, 'name' | 'kind' | 'url' | 'thumbnail_url'> }>) {
  const { t } = useTranslation();
  const label = t('marketing.mediaLibrary.previewAlt', { vars: { name: asset.name } });
  const family = familyOf(asset.kind);
  if (family === 'audio') {
    return (
      <Box component="audio" controls preload="none" src={asset.url} aria-label={label} sx={{ width: '100%' }} data-testid="media-preview-audio">
        <track kind="captions" />
      </Box>
    );
  }
  if (family === 'video') {
    return (
      <Box
        component="video"
        controls
        preload="metadata"
        src={asset.url}
        poster={asset.thumbnail_url || undefined}
        aria-label={label}
        sx={{ width: '100%', maxHeight: 360, borderRadius: 1, bgcolor: 'action.hover' }}
        data-testid="media-preview-video"
      >
        <track kind="captions" />
      </Box>
    );
  }
  return <Box component="img" src={asset.url} alt={label} sx={{ width: '100%', maxHeight: 360, objectFit: 'contain', borderRadius: 1, bgcolor: 'action.hover' }} />;
}
