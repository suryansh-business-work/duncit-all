import { Box, Button, List, ListItemButton, ListItemText, Paper, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { formatTutorialDuration, type PlaylistProgress } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import type { PartnerLearning } from './queries';

interface Props {
  rows: readonly PartnerLearning[];
  currentId: string;
  isWatched: (learning: PartnerLearning) => boolean;
  progress: PlaylistProgress;
  onOpen: (id: string) => void;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
}

const THUMB_SX = { width: 96, aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 } as const;

/** The studio's videos in order: thumbnail, title, length and a mark on the ones watched. */
export default function LearningPlaylist({ rows, currentId, isWatched, progress, onOpen, hasMore, loadingMore, onMore }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('partners.learning.playlistLabel');
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <Stack direction="row" sx={{ px: 2, pt: 1.5, alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="subtitle1" component="h2">
          {label}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="learning-progress">
          {t('partners.learning.progress', { vars: { done: progress.done, remaining: progress.remaining } })}
        </Typography>
      </Stack>
      <List aria-label={label} dense>
        {rows.map((learning) => {
          const current = learning.id === currentId;
          const watched = isWatched(learning);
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
                secondary={current ? t('partners.learning.nowPlaying') : formatTutorialDuration(learning.duration_sec)}
                slotProps={{ primary: { variant: 'body2' } }}
              />
              {watched && (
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
            {t('partners.learning.showMore')}
          </Button>
        </Box>
      )}
    </Paper>
  );
}
