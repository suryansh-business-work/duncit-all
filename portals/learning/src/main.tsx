import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, createPortalRuntime, mountPortal, ProfilePage, resolvePortalGraphqlUrl } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import { logs } from '@duncit/logs';
import { appConfig } from './config/app-config';
import { LEARNING_FALLBACK } from './i18n';
import LearningShell from './layout/LearningShell';
import { learningRoutes } from './routes';

/**
 * The Learning console, on learning.duncit.com: the staff training videos of
 * every console a person works in, with each person's progress, and for
 * Learning managers the team's progress and the video uploads.
 *
 * It mounts the shell the way `mountWelcomePortal` does, but with its own chrome
 * (`LearningShell`) so the sidebar lists the person's consoles and shows the
 * manager entries only to managers.
 *
 * `learning.*` and the player's `mweb.tutorials.*` are compiled into this build
 * so the console reads offline and before the Localization API answers.
 */
const graphqlUrl = resolvePortalGraphqlUrl(import.meta.env);
const { LoginPage, session, apolloClient } = createPortalRuntime(appConfig, graphqlUrl);
const authed = createAuthed({
  getToken: session.getToken,
  wrap: (element) => <LearningShell session={session}>{element}</LearningShell>,
});

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl,
  logsPortal: logs.portal.learning,
  i18nFallback: LEARNING_FALLBACK,
  loadUser: createSessionUserLoader(apolloClient),
  children: (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/profile" element={authed(<ProfilePage />)} />
      {learningRoutes(authed)}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  ),
});
