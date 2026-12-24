import { Link as RouterLink } from 'react-router';
import { Box, Card, CardActionArea, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useTranslation } from '@duncit/shell';
import { CopyButton } from '@duncit/ui';
import { formatClock } from '../lib/format';
import LabeledProgress from './LabeledProgress';
import VideoCounts, { type VideoCountsValue } from './VideoCounts';

export interface VideoCardProps {
  id: string;
  title: string;
  thumbnailUrl: string;
  durationSec: number;
  /** 0 to 100. */
  percent: number;
  done: boolean;
  /** Where the card opens (the watch page). */
  to: string;
  /** The full address the copy button puts on the clipboard. */
  url: string;
  /** A line under the title: its playlist or console. */
  caption?: string | null;
  /** Its views, likes and comments; left out where the server does not send them. */
  counts?: VideoCountsValue;
}

const THUMB_SX = { width: 1, aspectRatio: '16 / 9', objectFit: 'cover', display: 'block', bgcolor: 'action.hover' } as const;

/** One video: thumbnail with its length, title, a progress bar, a check mark once finished and a copy-link button. */
export default function VideoCard({ id, title, thumbnailUrl, durationSec, percent, done, to, url, caption, counts }: Readonly<VideoCardProps>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" sx={{ borderRadius: 2, height: 1, display: 'flex', flexDirection: 'column' }} data-testid={`video-card-${id}`}>
      <CardActionArea component={RouterLink} to={to} sx={{ flex: 1 }}>
        <Box sx={{ position: 'relative' }}>
          <Box component="img" src={thumbnailUrl} alt="" loading="lazy" sx={THUMB_SX} />
          <Typography
            variant="caption"
            sx={{ position: 'absolute', insetInlineEnd: 8, insetBlockEnd: 8, px: 0.75, borderRadius: 1, bgcolor: 'grey.900', color: 'common.white' }}
          >
            {formatClock(durationSec)}
          </Typography>
        </Box>
        <Stack spacing={0.5} sx={{ p: 1.5 }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start' }}>
            <Typography variant="subtitle2" component="h3" sx={{ flex: 1 }}>
              {title}
            </Typography>
            {done && <CheckCircleIcon fontSize="small" color="success" titleAccess={t('learning.video.completed')} data-testid={`video-done-${id}`} />}
          </Stack>
          {caption && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {caption}
            </Typography>
          )}
          {counts && <VideoCounts {...counts} />}
          <LabeledProgress
            value={percent}
            color={done ? 'success' : 'primary'}
            label={t('learning.video.progressLabel', { vars: { title } })}
          />
        </Stack>
      </CardActionArea>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', px: 1, pb: 0.5 }}>
        <CopyButton
          text={url}
          label={t('learning.video.copyLink', { vars: { title } })}
          doneMessage={t('learning.copy.done')}
          failedMessage={t('learning.copy.failed')}
        />
      </Stack>
    </Card>
  );
}
