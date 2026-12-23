import { Navigate, Route, useParams } from 'react-router';
import type { createAuthed } from '@duncit/shell';
import PortalLearningPage from './pages/portal/PortalLearningPage';

/** `/learn/:portal` opens that console's training; `/learn` alone names none, so it goes back to the dashboard. */
export function PortalRoute() {
  const { portal } = useParams();
  return portal ? <PortalLearningPage portal={portal} /> : <Navigate to="/" replace />;
}

/** The console's screens beside the dashboard and profile every console has: one console's training. */
export function learningRoutes(authed: ReturnType<typeof createAuthed>) {
  return <Route path="/learn/:portal?" element={authed(<PortalRoute />)} />;
}
