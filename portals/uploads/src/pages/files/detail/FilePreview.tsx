import { Alert, Box, Skeleton, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import FileThumb from '../../../components/FileThumb';
import { errorMessage } from '../../../lib/format';
import { downloadUrl } from '../../../lib/media-url';
import type { FileDetail } from './queries';
import { useFileAccess } from './useFileAccess';

const MEDIA_SX = { width: '100%', maxHeight: 360, borderRadius: 1, bgcolor: 'action.hover', display: 'block' } as const;

interface LiveProps {
  file: FileDetail;
  url: string;
}

/** The player, picture or PDF for a live file; anything else shows its icon. */
function LivePreview({ file, url }: Readonly<LiveProps>) {
  if (file.kind === 'IMAGE') {
    return <Box component="img" src={url} alt={file.file_name} sx={{ ...MEDIA_SX, objectFit: 'contain' }} />;
  }
  if (file.kind === 'VIDEO') {
    return (
      <Box component="video" src={url} controls preload="metadata" aria-label={file.file_name} sx={MEDIA_SX}>
        <track kind="captions" />
      </Box>
    );
  }
  if (file.kind === 'AUDIO') {
    return (
      <Box component="audio" src={url} controls preload="metadata" aria-label={file.file_name} sx={{ width: '100%' }}>
        <track kind="captions" />
      </Box>
    );
  }
  if (file.mime_type === 'application/pdf') {
    return <Box component="iframe" src={url} title={file.file_name} sx={{ ...MEDIA_SX, height: 360, border: 0 }} />;
  }
  return <FileThumb kind={file.kind} url={url} size={6} showImage={false} />;
}

/**
 * A large preview of the file, with Open and Download. A private one is shown
 * through its signed link. A deleted file is gone from its store, so it says
 * so instead of drawing a broken picture.
 */
export default function FilePreview({ file }: Readonly<{ file: FileDetail }>) {
  const { t } = useTranslation();
  const { url, loading, error } = useFileAccess(file);
  if (file.status === 'DELETED') {
    return <Alert severity="warning">{t('uploads.detail.deletedNotice')}</Alert>;
  }
  if (error && !url) return <Alert severity="warning">{errorMessage(error, t('uploads.detail.accessFailed'))}</Alert>;
  if (loading || !url) return <Skeleton variant="rounded" height={160} data-testid="uploads-preview-loading" />;
  return (
    <Stack spacing={1.5} data-testid="uploads-file-preview">
      <LivePreview file={file} url={url} />
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <DuncitButton variant="outlined" size="small" startIcon={<OpenInNewIcon />} href={url} target="_blank" rel="noopener noreferrer">
          {t('uploads.detail.openFile')}
        </DuncitButton>
        <DuncitButton variant="outlined" size="small" startIcon={<DownloadIcon />} href={downloadUrl(url, file.store)} target="_blank" rel="noopener noreferrer">
          {t('uploads.detail.download')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
