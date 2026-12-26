import { useRef, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Skeleton, Stack, useMediaQuery } from '@mui/material';
import { playlistProgress, type PlaylistProgress, type TutorialLanguageCode } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import LearningCountChips, { type LearningCounts } from './LearningCountChips';
import LearningNextStrip from './LearningNextStrip';
import LearningPlayer from './LearningPlayer';
import { loadPrefs } from './learningPrefs';
import LearningPlaylist, { type LearningPlaylistCopy } from './LearningPlaylist';
import LearningPreload from './LearningPreload';
import { rowInLanguage } from './learningSource';
import LearningWatchTabs, { type LearningWatchTab } from './LearningWatchTabs';
import type { LearningList } from './types';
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
  /** The video that is open, when the page's address decides it; else the viewer's picks do. */
  currentId?: string;
  /** The language the page wants (its toggle or link); the viewer's own choice follows it. */
  language?: TutorialLanguageCode;
  onLanguageChange?: (language: TutorialLanguageCode) => void;
  /** Where to open, in seconds (a link's `?t=`); else where the viewer left off. */
  startAt?: number;
  /** The playlist's slug: shared links carry it as `?list=`. */
  listSlug?: string;
  /** The viewer picked another video (or the next one began): the page can move its address. */
  onNavigate?: (id: string) => void;
  /** Called once when the server says a video is now completed. */
  onCompleted?: (id: string) => void;
  /** Replaces the playlist column; `null` draws no column. Left out, the player's own playlist is drawn. */
  sidebar?: ReactNode | null;
  /** Drawn under the player. When given the page draws the title and actions itself, so the player draws none. */
  below?: ReactNode;
  /** Views, likes and comments, drawn under the title. */
  stats?: LearningCounts;
  /** Tabs the page adds under the player (Comments, Ask AI...); on a phone the playlist is the first tab. */
  extraTabs?: readonly LearningWatchTab[];
}

/**
 * A list of Learnings to watch: the player beside the playlist, with their
 * loading, empty and failed states, and what was played and watched told to
 * the server. Key it on whatever picks the list, so a new list starts at its
 * first video.
 */
export default function LearningWatch({ list, copy, currentId: openId, language, onLanguageChange, startAt, listSlug, onNavigate, onCompleted, sidebar, below, stats, extraTabs }: Readonly<LearningWatchProps>) {
  const { t } = useTranslation();
  const watch = useLearningProgress();
  const compact = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [startedId, setStartedId] = useState<string | null>(null);
  const [theater, setTheater] = useState(() => loadPrefs().theater);
  const tabsRef = useRef<HTMLDivElement>(null);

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
  const wantedId = openId ?? pickedId;
  const current = list.rows.find((row) => row.id === wantedId) ?? list.rows[0];
  if (!current) return <Alert severity="info">{copy.empty}</Alert>;

  const watched = new Set(list.rows.filter(watch.isWatched).map((row) => row.id));
  const progress = playlistProgress(
    list.rows.map((row) => row.id),
    watched,
    current.id,
  );
  const open = (id: string) => {
    setPickedId(id);
    setAutoPlay(true);
    onNavigate?.(id);
  };
  const nextRow = progress.nextId ? list.rows.find((row) => row.id === progress.nextId) : undefined;
  // The up-next card speaks the chosen language; playing it still uses the row itself.
  const nextShown = nextRow ? rowInLanguage(nextRow, language) : undefined;
  const previousRow = list.rows[list.rows.findIndex((row) => row.id === current.id) - 1];
  const builtIn = sidebar === undefined;
  const playlist = (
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
  );
  // On a phone the playlist joins the page's tabs; otherwise it is the column beside the player.
  const tabs = [...(compact && builtIn && extraTabs?.length ? [{ key: 'playlist', label: copy.heading, content: playlist }] : []), ...(extraTabs ?? [])];
  const inTabs = tabs.some((tab) => tab.key === 'playlist');
  const column = builtIn ? !inTabs && playlist : sidebar;

  // Theater gives the picture the whole width; only the columns change, so playback carries on.
  return (
    <Box data-theater={theater} sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: column && !theater ? 'minmax(0, 2fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' } }}>
      <Stack spacing={2} sx={{ minWidth: 0 }}>
        <LearningPlayer
          key={current.id}
          learning={current}
          autoPlay={autoPlay}
          onNext={nextRow ? () => open(nextRow.id) : undefined}
          onPrevious={previousRow ? () => open(previousRow.id) : undefined}
          onPlay={() => {
            watch.onPlay(current.id);
            setStartedId(current.id);
          }}
          onTime={(position, duration) => watch.onTime(current, position, duration)}
          onEnded={() => watch.onEnded(current)}
          onCompleted={(id) => {
            watch.markDone(id);
            onCompleted?.(id);
          }}
          chaptersLabel={copy.chapters}
          language={language}
          onLanguageChange={onLanguageChange}
          startAt={startAt}
          listSlug={listSlug}
          next={nextShown ? { title: nextShown.title, thumbnail_url: nextShown.thumbnail_url } : undefined}
          showDetails={below === undefined}
          titleExtra={stats ? <LearningCountChips counts={stats} /> : undefined}
          details={below}
          theater={theater}
          onTheater={setTheater}
        />
        {compact && inTabs && <LearningNextStrip next={nextShown} targetRef={tabsRef} />}
        <Box ref={tabsRef}>{tabs[0] && <LearningWatchTabs tabs={[tabs[0], ...tabs.slice(1)]} />}</Box>
      </Stack>
      {column && (
        <Box sx={{ minWidth: 0, alignSelf: 'stretch' }}>
          {builtIn ? (
            <Box
              sx={(theme) => ({
                // Beside the player the playlist stays in view and scrolls on its own.
                [theme.breakpoints.up('md')]: theater ? {} : { position: 'sticky', top: theme.spacing(2), maxHeight: `calc(100dvh - ${theme.spacing(4)})`, overflowY: 'auto' },
              })}
            >
              {column}
            </Box>
          ) : (
            column
          )}
        </Box>
      )}
      {startedId === current.id && <LearningPreload url={nextRow?.video_url} />}
    </Box>
  );
}
