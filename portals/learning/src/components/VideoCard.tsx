import { Link as RouterLink } from 'react-router';
import { Box, Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { LearningShareButtons, useTranslation } from '@duncit/shell';
import { formatClock } from '../lib/format';
import type { LearningLanguage } from '../lib/types';
import EditVideoButton from './EditVideoButton';
import LabeledProgress from './LabeledProgress';
import OnlyLanguageChip from './OnlyLanguageChip';
import VideoCounts, { type VideoCountsValue } from './VideoCounts';

export interface VideoCardProps {
  id: string;
  title: string;
  thumbnailUrl: string;
  durationSec: number;
  /** 0 to 100. */
  percent: number;
  done: boolean;
  /** Opened but not finished. */
  started?: boolean;
  /** Where the card opens (the watch page). */
  to: string;
  /** The video's short address, for Share and Copy link. */
  url: string;
  /** A line under the title: its playlist or console. */
  caption?: string | null;
  /** Its views, likes and comments; left out where the server does not send them. */
  counts?: VideoCountsValue;
  /** Set when the video exists in one language only. */
  onlyLanguage?: LearningLanguage | null;
  /** Managers get an Edit button. */
  editable?: boolean;
}

const THUMB_SX = { width: 1, aspectRatio: '16 / 9', objectFit: 'cover', display: 'block', bgcolor: 'action.hover' } as const;

/** One video: thumbnail with its length, title, its state, a progress bar, and Share / Copy link (Edit for managers). */
export default function VideoCard({ id, title, thumbnailUrl, durationSec, percent, done, started = false, to, url, caption, counts, onlyLanguage, editable = false }: Readonly<VideoCardProps>) {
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
          {(started || onlyLanguage) && (
            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {started && <Chip size="small" color="primary" variant="outlined" label={t('learning.video.started')} />}
              <OnlyLanguageChip language={onlyLanguage} />
            </Stack>
          )}
          {counts && <VideoCounts {...counts} />}
          <LabeledProgress value={percent} color={done ? 'success' : 'primary'} label={t('learning.video.progressLabel', { vars: { title } })} />
        </Stack>
      </CardActionArea>
      <Stack direction="row" sx={{ justifyContent: 'flex-end', alignItems: 'center', px: 1, pb: 0.5 }}>
        {editable && <EditVideoButton tutorialId={id} title={title} />}
        <LearningShareButtons url={url} title={title} size="small" />
      </Stack>
    </Card>
  );
}
