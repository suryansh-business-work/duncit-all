import { lazy, Suspense } from 'react';
import { Navigate, Route, useParams } from 'react-router';
import { createAuthed } from '@duncit/shell';
import { Loader } from '@duncit/ui';
import { LINK_PATH, portalPath, TEAM_PATH, UPLOADS_PATH } from './lib/learning';
import PlaylistLinkPage from './pages/link/PlaylistLinkPage';
import LearningDashboardPage from './pages/dashboard/LearningDashboardPage';
import PlaylistPage from './pages/portal/PlaylistPage';
import PortalLearningPage from './pages/portal/PortalLearningPage';
import TeamPage from './pages/team/TeamPage';
import UserReportPage from './pages/team/UserReportPage';
import WatchPage from './pages/watch/WatchPage';

// Managers only, and heavy (uploads + tables): its code loads when someone opens it.
const VideoUploadsPage = lazy(() => import('./pages/uploads/VideoUploadsPage'));

/** `/p/:portal`: one console's playlists. */
export function PortalRoute() {
  const { portal } = useParams();
  return portal ? <PortalLearningPage key={portal} portal={portal} /> : <Navigate to="/" replace />;
}

/** `/p/:portal/list/:slug`: one playlist. */
export function PlaylistRoute() {
  const { portal, slug } = useParams();
  return portal && slug ? <PlaylistPage key={`${portal}/${slug}`} portal={portal} slug={slug} /> : <Navigate to="/" replace />;
}

/** `/l/:id`: a playlist's short permanent link. */
export function PlaylistLinkRoute() {
  const { id } = useParams();
  return id ? <PlaylistLinkPage id={id} /> : <Navigate to="/" replace />;
}

/** `/watch/:id`: one video. */
export function WatchRoute() {
  const { id } = useParams();
  return id ? <WatchPage id={id} /> : <Navigate to="/" replace />;
}

/** `/team/:userId`: one person's report. */
export function UserReportRoute() {
  const { userId } = useParams();
  return userId ? <UserReportPage key={userId} userId={userId} /> : <Navigate to={TEAM_PATH} replace />;
}

/** The first version of the console lived at `/learn/:portal`; those bookmarks keep working. */
export function LegacyPortalRoute() {
  const { portal } = useParams();
  return <Navigate to={portal ? portalPath(portal) : '/'} replace />;
}

/**
 * The console's screens beside the profile every console has: the dashboard,
 * a console's playlists and each playlist, the watch page, the team report
 * and, for managers, the video uploads.
 */
export function learningRoutes(authed: ReturnType<typeof createAuthed>) {
  return (
    <>
      <Route path="/" element={authed(<LearningDashboardPage />)} />
      <Route path="/p/:portal" element={authed(<PortalRoute />)} />
      <Route path="/p/:portal/list/:slug" element={authed(<PlaylistRoute />)} />
      <Route path="/watch/:id" element={authed(<WatchRoute />)} />
      <Route path={`${LINK_PATH}/:id`} element={authed(<PlaylistLinkRoute />)} />
      <Route path={TEAM_PATH} element={authed(<TeamPage />)} />
      <Route path={`${TEAM_PATH}/:userId`} element={authed(<UserReportRoute />)} />
      <Route
        path={UPLOADS_PATH}
        element={authed(
          <Suspense fallback={<Loader variant="page" />}>
            <VideoUploadsPage />
          </Suspense>,
        )}
      />
      <Route path="/learn/:portal?" element={authed(<LegacyPortalRoute />)} />
    </>
  );
}
