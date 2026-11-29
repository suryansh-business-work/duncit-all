import { Alert, Box } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import FileThumb from '../../../components/FileThumb';
import type { FileDetail } from './queries';

const MEDIA_SX = { width: '100%', maxHeight: 360, borderRadius: 1, bgcolor: 'action.hover', display: 'block' } as const;

/** The player or picture for a live file; anything else is opened in a new tab. */
function LivePreview({ file }: Readonly<{ file: FileDetail }>) {
  const { t } = useTranslation();
  if (file.kind === 'IMAGE') {
    return <Box component="img" src={file.url} alt={file.file_name} sx={{ ...MEDIA_SX, objectFit: 'contain' }} />;
  }
  if (file.kind === 'VIDEO') {
    return (
      <Box component="video" src={file.url} controls preload="metadata" aria-label={file.file_name} sx={MEDIA_SX}>
        <track kind="captions" />
      </Box>
    );
  }
  if (file.kind === 'AUDIO') {
    return (
      <Box component="audio" src={file.url} controls preload="metadata" aria-label={file.file_name} sx={{ width: '100%' }}>
        <track kind="captions" />
      </Box>
    );
  }
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <FileThumb kind={file.kind} url={file.url} size={6} showImage={false} />
      <DuncitButton variant="outlined" size="small" startIcon={<OpenInNewIcon />} href={file.url} target="_blank" rel="noopener noreferrer">
        {t('uploads.detail.openFile')}
      </DuncitButton>
    </Box>
  );
}

/**
 * A large preview of the file. A deleted file is gone from its store, so it
 * says so instead of drawing a broken picture.
 */
export default function FilePreview({ file }: Readonly<{ file: FileDetail }>) {
  const { t } = useTranslation();
  if (file.status === 'DELETED') {
    return <Alert severity="warning">{t('uploads.detail.deletedNotice')}</Alert>;
  }
  return (
    <Box data-testid="uploads-file-preview">
      <LivePreview file={file} />
    </Box>
  );
}
