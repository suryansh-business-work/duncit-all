import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { useMediaQuery } from '@mui/material';
import { useSession } from '@duncit/app-settings';
import { LearningWatch, rowInLanguage, usePageMeta, useSetBreadcrumbs, useTranslation } from '@duncit/shell';
import { markCompleted } from '../../lib/cache';
import { appConfig } from '../../config/app-config';
import { useRegisterUploadDefaults } from '../../layout/uploadDefaults';
import { absoluteUrl, isLearningManager, playlistPath, playlistSlug, portalName, portalPath, watchPath } from '../../lib/learning';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import { useWatchVideo } from './useWatchVideo';
import WatchHeader from './WatchHeader';
import WatchSidebar from './WatchSidebar';
import WatchState from './WatchState';
import { watchCopy } from './watchCopy';
import { watchTabs } from './watchTabs';

/** `?t=` as seconds to start at: a positive number, else the player resumes where the viewer left off. */
function startOf(raw: string | null): number | undefined {
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

/**
 * One video (`/watch/:id?t=&list=&p=&c=`). Desktop: the player with the
 * playlist in a sticky column that scrolls on its own. Phones and tablets: the
 * player, then tabs (Playlist, Comments, Ask AI). Playing reports watch time;
 * finishing ticks the check mark live.
 */
export default function WatchPage({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useApolloClient();
  const [params] = useSearchParams();
  const { roles } = useSession();
  const compact = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const [language, setLanguage] = useLearningLanguage();
  const video = useWatchVideo(id, params.get('p'));
  const current = video.current;
  useRegisterUploadDefaults(current?.portal, current?.playlist);
  // What the page reads follows the player's language; the rows the player holds stay as they are.
  const titled = current ? rowInLanguage(current, language) : undefined;
  const sidebarRows = useMemo(() => video.playlist.map((row) => rowInLanguage(row, language)), [video.playlist, language]);

  const portal = current?.portal ?? params.get('p') ?? '';
  const slug = titled?.playlist ? playlistSlug(titled.playlist) : '';
  const name = portal ? portalName(t, { portal }) : '';
  usePageMeta({ title: titled?.title ?? '', appName: appConfig.fullName });
  useSetBreadcrumbs(
    titled
      ? [
          { label: name, to: portalPath(portal) },
          ...(titled.playlist ? [{ label: titled.playlist, to: playlistPath(portal, slug) }] : []),
          { label: titled.title },
        ]
      : null,
  );

  if (video.status !== 'ready') return <WatchState status={video.status} retry={video.retry} />;
  const { current: opened, playlist, retry } = video;
  const shown = rowInLanguage(opened, language);
  // Edit opens the recording whose words are on screen.
  const editId = opened.language_versions?.find((version) => version.language === language)?.id;

  const videoUrl = absoluteUrl(watchPath(shown.id));
  const list = { rows: playlist, loading: false, retry, hasMore: false, loadingMore: false, loadMore: retry };
  const openVideo = (next: string, at?: number | null) => navigate(watchPath(next, { list: slug || null, portal, t: at ?? null }));
  const sidebar = <WatchSidebar name={shown.playlist ?? null} portal={portal} slug={slug} rows={sidebarRows} currentId={shown.id} placement={compact ? 'tab' : 'column'} />;

  const manager = isLearningManager(roles);
  const tabs = watchTabs({
    t,
    compact,
    playlist: sidebar,
    tutorialId: shown.id,
    portal,
    language,
    canModerate: manager,
    commentCount: shown.comment_count,
    highlightCommentId: params.get('c') ?? undefined,
    onOpenSource: (source) => openVideo(source.tutorial_id, source.start_sec),
  });

  return (
    <LearningWatch
      list={list}
      copy={watchCopy(t)}
      currentId={shown.id}
      language={language}
      onLanguageChange={setLanguage}
      startAt={startOf(params.get('t'))}
      listSlug={params.get('list') ?? slug}
      onNavigate={(next) => openVideo(next)}
      onCompleted={(completedId) => markCompleted(client.cache, completedId)}
      sidebar={compact ? null : sidebar}
      below={<WatchHeader video={shown} portalLabel={name} videoUrl={videoUrl} editable={manager} editId={editId} />}
      extraTabs={tabs}
    />
  );
}
