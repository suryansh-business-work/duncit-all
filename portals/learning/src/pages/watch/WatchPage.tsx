import { useNavigate, useSearchParams } from 'react-router';
import { useApolloClient } from '@apollo/client/react';
import { Stack, useMediaQuery } from '@mui/material';
import { useSession } from '@duncit/app-settings';
import { LearningWatch, usePageMeta, useSetBreadcrumbs, useTranslation } from '@duncit/shell';
import { markCompleted } from '../../lib/cache';
import { appConfig } from '../../config/app-config';
import { useRegisterUploadDefaults } from '../../layout/uploadDefaults';
import { absoluteUrl, isLearningManager, playlistPath, playlistSlug, portalName, portalPath, watchPath } from '../../lib/learning';
import { useLearningLanguage } from '../../lib/useLearningLanguage';
import { useWatchVideo } from './useWatchVideo';
import WatchHeader from './WatchHeader';
import WatchLinks from './WatchLinks';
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

  const portal = current?.portal ?? params.get('p') ?? '';
  const slug = current?.playlist ? playlistSlug(current.playlist) : '';
  const name = portal ? portalName(t, { portal }) : '';
  usePageMeta({ title: current?.title ?? '', appName: appConfig.fullName });
  useSetBreadcrumbs(
    current
      ? [
          { label: name, to: portalPath(portal) },
          ...(current.playlist ? [{ label: current.playlist, to: playlistPath(portal, slug) }] : []),
          { label: current.title },
        ]
      : null,
  );

  if (video.status !== 'ready') return <WatchState status={video.status} retry={video.retry} />;
  const { current: shown, playlist, retry } = video;

  const videoUrl = absoluteUrl(watchPath(shown.id, { list: slug || null }));
  const list = { rows: playlist, loading: false, retry, hasMore: false, loadingMore: false, loadMore: retry };
  const openVideo = (next: string, at?: number | null) => navigate(watchPath(next, { list: slug || null, portal, t: at ?? null }));
  const sidebar = <WatchSidebar name={shown.playlist ?? null} portal={portal} slug={slug} rows={playlist} currentId={shown.id} placement={compact ? 'tab' : 'column'} />;

  const tabs = watchTabs({
    t,
    compact,
    playlist: sidebar,
    tutorialId: shown.id,
    portal,
    language,
    canModerate: isLearningManager(roles),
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
      below={
        <Stack spacing={2}>
          <WatchHeader video={shown} portalLabel={name} videoUrl={videoUrl} />
          <WatchLinks videoUrl={videoUrl} playlistUrl={shown.playlist ? absoluteUrl(playlistPath(portal, slug)) : null} />
        </Stack>
      }
      extraTabs={tabs}
    />
  );
}
