import { Button, Paper, Stack, Typography } from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { formatTutorialDuration } from '@duncit/utils';
import { formatStorage } from '../../../lib/format';
import { LEARNING_PORTAL_LOGGER } from '../../../lib/learning';
import { useVideoDownload } from '../../../lib/useVideoDownload';
import type { LearningVideoRow } from '../types';

/** The stored file's name: the last part of its address. */
const fileNameOf = (url: string) => url.split('?')[0].split('/').filter(Boolean).pop() ?? url;

/** What is stored now, before it is replaced: its name, length and size, with Play and Download. */
export default function CurrentVideoFile({ video }: Readonly<{ video: LearningVideoRow }>) {
  const { t } = useTranslation();
  const { download, busy } = useVideoDownload();
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack spacing={1}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
          {t('learning.video.currentFile', { vars: { name: fileNameOf(video.video_url) } })}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('learning.video.currentDetails', { vars: { duration: formatTutorialDuration(video.duration_sec), size: formatStorage(video.size_bytes) ?? t('learning.video.sizeUnknown') } })}
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button size="small" variant="outlined" startIcon={<PlayArrowIcon />} href={video.video_url} target="_blank" rel="noopener noreferrer">
            {t('learning.video.playCurrent')}
          </Button>
          <Button size="small" variant="outlined" startIcon={<FileDownloadOutlinedIcon />} disabled={busy} onClick={() => fireAndForget(download(video.id), LEARNING_PORTAL_LOGGER, 'LearningDownload', 'current')}>
            {t('learning.video.download', { vars: { title: video.title } })}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
