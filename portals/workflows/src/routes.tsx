import { Route } from 'react-router';
import type { createAuthed } from '@duncit/shell';
import ApprovalsPage from './pages/approvals/ApprovalsPage';
import BuilderPage from './pages/builder/BuilderPage';
import DecisionsPage from './pages/decisions/DecisionsPage';
import RunPage from './pages/run/RunPage';
import RunsPage from './pages/runs/RunsPage';
import SchedulerPage from './pages/scheduler/SchedulerPage';
import SettingsPage from './pages/settings/SettingsPage';
import WorkflowsPage from './pages/workflows/WorkflowsPage';

/** The console's screens, beside the dashboard and profile every console has. Each sits behind its own error boundary. */
export function workflowRoutes(authed: ReturnType<typeof createAuthed>) {
  return (
    <>
      <Route path="/workflows" element={authed(<WorkflowsPage />)} />
      <Route path="/workflows/:workflowId" element={authed(<BuilderPage />)} />
      <Route path="/runs" element={authed(<RunsPage />)} />
      <Route path="/runs/:runId" element={authed(<RunPage />)} />
      <Route path="/scheduler" element={authed(<SchedulerPage />)} />
      <Route path="/approvals" element={authed(<ApprovalsPage />)} />
      <Route path="/decisions" element={authed(<DecisionsPage />)} />
      <Route path="/settings" element={authed(<SettingsPage />)} />
    </>
  );
}
