import { useState } from 'react';
import { Alert, Box, Button, Skeleton, Stack } from '@mui/material';
import { playlistProgress } from '@duncit/utils';
import { useTranslation } from '../../i18n';
import LearningPlayer from './LearningPlayer';
import LearningPlaylist from './LearningPlaylist';
import { useLearningPlaylist } from './useLearningPlaylist';
import { useLearningProgress } from './useLearningProgress';

/** One studio's Learnings: the player beside the playlist, with its loading, empty and failed states. */
export default function LearningStudio({ app }: Readonly<{ app: string }>) {
  const { t } = useTranslation();
  const list = useLearningPlaylist(app);
  const watch = useLearningProgress();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);

  if (list.loading) {
    return (
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} role="status" aria-label={t('partners.learning.loading')}>
        <Skeleton variant="rounded" sx={{ flex: 2, aspectRatio: '16 / 9', height: 'auto' }} />
        <Skeleton variant="rounded" sx={{ flex: 1, minHeight: 240 }} />
      </Stack>
    );
  }
  if (list.error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={list.retry}>
            {t('mweb.tutorials.retry')}
          </Button>
        }
      >
        {t('mweb.tutorials.loadFailed')}
      </Alert>
    );
  }
  const current = list.rows.find((row) => row.id === currentId) ?? list.rows[0];
  if (!current) return <Alert severity="info">{t('partners.learning.empty')}</Alert>;

  const watched = new Set(list.rows.filter(watch.isWatched).map((row) => row.id));
  const progress = playlistProgress(
    list.rows.map((row) => row.id),
    watched,
    current.id,
  );
  const open = (id: string) => {
    setCurrentId(id);
    setAutoPlay(true);
  };
  const nextId = progress.nextId;

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: 'flex-start' }}>
      <Box sx={{ flex: 2, minWidth: 0, width: 1 }}>
        <LearningPlayer
          key={current.id}
          learning={current}
          autoPlay={autoPlay}
          onNext={nextId ? () => open(nextId) : undefined}
          onPlay={() => watch.onPlay(current.id)}
          onTime={(position, duration) => watch.onTime(current, position, duration)}
          onEnded={() => watch.onEnded(current)}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, width: 1 }}>
        <LearningPlaylist
          rows={list.rows}
          currentId={current.id}
          isWatched={(row) => watched.has(row.id)}
          progress={progress}
          onOpen={open}
          hasMore={list.hasMore}
          loadingMore={list.loadingMore}
          onMore={list.loadMore}
        />
      </Box>
    </Stack>
  );
}
