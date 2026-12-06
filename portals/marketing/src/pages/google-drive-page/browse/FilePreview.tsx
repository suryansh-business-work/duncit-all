import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { DriveFile } from '../queries';

const MEDIA_SX = { width: '100%', maxHeight: 360, borderRadius: 1, bgcolor: 'action.hover' } as const;

/**
 * A Drive file, large, streamed from the signed media link — never copied
 * into the page first: a video or a sound file plays with the browser's own
 * controls, a picture shows its preview. Other files have none.
 */
export default function FilePreview({ file }: Readonly<{ file: DriveFile }>) {
  const { t } = useTranslation();
  const label = t('marketing.googleDrive.previewAlt', { vars: { name: file.name } });
  if (file.kind === 'VIDEO' && file.download_url) {
    return (
      <Box component="video" controls preload="metadata" src={file.download_url} poster={file.thumbnail_url || undefined} aria-label={label} sx={MEDIA_SX} data-testid="drive-preview-video">
        <track kind="captions" />
      </Box>
    );
  }
  if (file.kind === 'AUDIO' && file.download_url) {
    return (
      <Box component="audio" controls preload="none" src={file.download_url} aria-label={label} sx={{ width: '100%' }} data-testid="drive-preview-audio">
        <track kind="captions" />
      </Box>
    );
  }
  const picture = file.thumbnail_url || (file.kind === 'IMAGE' ? file.download_url : '');
  if (!picture) return null;
  return <Box component="img" src={picture} alt={label} loading="lazy" sx={{ ...MEDIA_SX, objectFit: 'contain' }} data-testid="drive-preview-image" />;
}
