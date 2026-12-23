import { useState } from 'react';
import { Alert, Box, Button, Skeleton, Stack } from '@mui/material';
import { playlistProgress, type PlaylistProgress } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import LearningPlayer from './LearningPlayer';
import LearningPlaylist, { type LearningPlaylistCopy } from './LearningPlaylist';
import type { LearningList, LearningVideo } from './types';
import { useLearningProgress } from './useLearningProgress';

/** The words a console gives the watch view, in its own namespace. */
export interface LearningWatchCopy extends Omit<LearningPlaylistCopy, 'progress'> {
  /** The loading placeholder's name for screen readers. */
  loading: string;
  /** Said when the list has no videos. */
  empty: string;
  /** The playlist's count line, from where the viewer is in it. */
  progress: (progress: PlaylistProgress) => string;
  /** The chapter list's heading; leave it out to draw no chapters. */
  chapters?: string;
}

export interface LearningWatchProps {
  list: LearningList;
  copy: LearningWatchCopy;
}

/**
 * A list of Learnings to watch: the player beside the playlist, with their
 * loading, empty and failed states, and what was played and watched told to
 * the server. Key it on whatever picks the list, so a new list starts at its
 * first video.
 */
export default function LearningWatch({ list, copy }: Readonly<LearningWatchProps>) {
  const { t } = useTranslation();
  const watch = useLearningProgress();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);

  if (list.loading) {
    return (
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} role="status" aria-label={copy.loading}>
        <Skeleton variant="rounded" sx={{ flex: 2, aspectRatio: '16 / 9', height: 'auto' }} />
        <Skeleton variant="rounded" sx={{ flex: 1, minHeight: (theme) => theme.spacing(30) }} />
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
  if (!current) return <Alert severity="info">{copy.empty}</Alert>;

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
          chaptersLabel={copy.chapters}
        />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, width: 1 }}>
        <LearningPlaylist
          rows={list.rows}
          currentId={current.id}
          isWatched={(row) => watched.has(row.id)}
          onOpen={open}
          hasMore={list.hasMore}
          loadingMore={list.loadingMore}
          onMore={list.loadMore}
          copy={{ heading: copy.heading, nowPlaying: copy.nowPlaying, showMore: copy.showMore, progress: copy.progress(progress) }}
        />
      </Box>
    </Stack>
  );
}
