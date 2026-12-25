import { Link as RouterLink } from 'react-router';
import { Box, ListItem, ListItemButton, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { LearningShareButtons, useTranslation } from '@duncit/shell';
import LabeledProgress from '../../components/LabeledProgress';
import OnlyLanguageChip from '../../components/OnlyLanguageChip';
import VideoCounts from '../../components/VideoCounts';
import { formatClock } from '../../lib/format';
import { absoluteUrl, cardPercent, isDone, isStarted, watchPath } from '../../lib/learning';
import type { StaffLearning } from '../../lib/queries';

export interface WatchSidebarItemProps {
  row: StaffLearning;
  /** Its place in the playlist, from 1. */
  position: number;
  current: boolean;
  /** The address it opens inside the playlist. */
  to: string;
}

/** One video of the playlist beside the player, with its own Share / Copy link. */
export default function WatchSidebarItem({ row, position, current, to }: Readonly<WatchSidebarItemProps>) {
  const { t } = useTranslation();
  const done = isDone(row);
  const state = !done && isStarted(row) ? t('learning.video.started') : formatClock(row.duration_sec);
  return (
    <ListItem disablePadding data-current={current || undefined} sx={{ display: 'block' }}>
      <ListItemButton component={RouterLink} to={to} selected={current} aria-current={current ? 'true' : undefined} sx={{ gap: 1.5, alignItems: 'flex-start' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: (theme) => theme.spacing(2.5), pt: 0.25 }}>
          {position}
        </Typography>
        <Box component="img" src={row.thumbnail_url} alt="" loading="lazy" sx={{ width: (theme) => theme.spacing(12), aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 }} />
        <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2">{row.title}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {current ? t('learning.watch.nowPlaying') : state}
          </Typography>
          <OnlyLanguageChip language={row.only_language} />
          <VideoCounts views={row.view_count} likes={row.like_count} comments={row.comment_count} />
          <LabeledProgress value={cardPercent(row)} color={done ? 'success' : 'primary'} label={t('learning.video.progressLabel', { vars: { title: row.title } })} text="" />
        </Stack>
        {done && <CheckCircleIcon fontSize="small" color="success" titleAccess={t('learning.video.completed')} data-testid={`sidebar-done-${row.id}`} />}
      </ListItemButton>
      <Box role="group" aria-label={row.title} sx={{ px: 2, pb: 1 }}>
        <LearningShareButtons url={absoluteUrl(watchPath(row.id))} title={row.title} size="small" />
      </Box>
    </ListItem>
  );
}
