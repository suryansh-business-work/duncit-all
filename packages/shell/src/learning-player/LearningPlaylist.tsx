import { Box, Button, List, ListItemButton, ListItemText, Paper, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import type { LearningVideo } from './types';

/** The playlist's own words, in the console's namespace. */
export interface LearningPlaylistCopy {
  /** The list's heading and its name for screen readers. */
  heading: string;
  /** "{done} done, {remaining} left", already filled in. */
  progress: string;
  nowPlaying: string;
  showMore: string;
}

interface Props {
  rows: readonly LearningVideo[];
  currentId: string;
  isWatched: (learning: LearningVideo) => boolean;
  onOpen: (id: string) => void;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
  copy: LearningPlaylistCopy;
}

const THUMB_SX = { width: 96, aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 } as const;

/** The videos in order: thumbnail, title, length and a mark on the ones watched. */
export default function LearningPlaylist({ rows, currentId, isWatched, onOpen, hasMore, loadingMore, onMore, copy }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <Stack direction="row" sx={{ px: 2, pt: 1.5, alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="subtitle1" component="h2">
          {copy.heading}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="learning-progress">
          {copy.progress}
        </Typography>
      </Stack>
      <List aria-label={copy.heading} dense>
        {rows.map((learning) => {
          const current = learning.id === currentId;
          return (
            <ListItemButton
              key={learning.id}
              selected={current}
              aria-current={current ? 'true' : undefined}
              onClick={() => onOpen(learning.id)}
              sx={{ gap: 1.5, alignItems: 'flex-start' }}
            >
              <Box component="img" src={learning.thumbnail_url} alt="" sx={THUMB_SX} />
              <ListItemText
                primary={learning.title}
                secondary={current ? copy.nowPlaying : formatTutorialDuration(learning.duration_sec)}
                slotProps={{ primary: { variant: 'body2' } }}
              />
              {isWatched(learning) && (
                <CheckCircleIcon
                  fontSize="small"
                  color="success"
                  titleAccess={t('mweb.tutorials.watchedA11y')}
                  data-testid={`learning-watched-${learning.id}`}
                />
              )}
            </ListItemButton>
          );
        })}
      </List>
      {hasMore && (
        <Box sx={{ px: 2, pb: 1.5 }}>
          <Button size="small" onClick={onMore} disabled={loadingMore} fullWidth>
            {copy.showMore}
          </Button>
        </Box>
      )}
    </Paper>
  );
}
