import { LinearProgress, Stack, Typography } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFileOutlined';
import { useTranslation } from '@duncit/shell';
import { formatBytes, formatTutorialDuration } from '@duncit/utils';
import FilePickButton from './FilePickButton';
import type { FileStage } from './useVideoFile';

interface Props {
  url: string;
  durationSec: number;
  sizeBytes: number;
  /** The formats and size the admin allows. */
  hint: string;
  stage: FileStage;
  pct: number;
  /** What the last pick or upload said went wrong. */
  error: string | null;
  /** What the form's own rules say (no video yet). */
  fieldError?: string;
  onFile: (file: File) => void;
}

/** The video file: choose it, watch it upload, see its length and size once it is in. */
export default function VideoFileField({ url, durationSec, sizeBytes, hint, stage, pct, error, fieldError, onFile }: Readonly<Props>) {
  const { t } = useTranslation();
  const busy = stage !== 'idle';
  const problem = error ?? fieldError;
  let status: string | null = null;
  if (stage === 'reading') status = t('learning.uploads.videoReading');
  else if (stage === 'uploading') status = t('learning.uploads.videoUploading', { vars: { pct } });
  else if (url) status = t('learning.uploads.videoUploaded', { vars: { duration: formatTutorialDuration(durationSec), size: formatBytes(sizeBytes) } });

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="span">
        {t('learning.uploads.fieldVideo')}
      </Typography>
      <div>
        <FilePickButton
          testId="upload-video"
          label={t(url ? 'learning.uploads.replaceVideo' : 'learning.uploads.chooseVideo')}
          accept="video/*"
          startIcon={<UploadFileIcon />}
          disabled={busy}
          onFile={onFile}
        />
      </div>
      {stage === 'uploading' && <LinearProgress variant="determinate" value={pct} aria-label={status ?? undefined} />}
      {status && (
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {status}
        </Typography>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {hint}
      </Typography>
      {problem && (
        <Typography variant="caption" role="alert" sx={{ color: 'error.main' }}>
          {problem}
        </Typography>
      )}
    </Stack>
  );
}
