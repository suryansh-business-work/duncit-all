import type { ReactElement, ReactNode } from 'react';
import { Navigate, Route } from 'react-router';
import { RequirePermission } from './shared/access';
import { SIMULATOR_PATHS, SIMULATOR_ROOT } from './shared/paths';
import OverviewPage from './overview';
import LaunchPage from './launch';
import WorkspacePage from './launch/workspace';
import DevicesPage from './devices';
import VaultPage from './vault';
import AccessPage from './access';
import ScenariosPage from './scenarios';
import ScenarioEditorPage from './scenarios/editor';
import RecordingsPage from './recordings';
import VideosPage from './editor';
import VideoEditorPage from './editor/studio';
import GenerationListPage from './generation';
import GenerationPage from './generation/video';
import RendersPage from './renders';
import PublishingPage from './publishing';
import LogsPage from './logs';
import SettingsPage from './settings';

type Authed = (element: ReactElement) => ReactNode;

/** Every App Web Simulator page, each behind the permission the server asks for it. */
export function simulatorRoutes(authed: Authed) {
  const page = (path: string, permission: string, element: ReactNode) => (
    <Route key={path} path={path} element={authed(<RequirePermission permission={permission}>{element}</RequirePermission>)} />
  );
  return [
    <Route key={SIMULATOR_ROOT} path={SIMULATOR_ROOT} element={<Navigate to={SIMULATOR_PATHS.overview} replace />} />,
    page(SIMULATOR_PATHS.overview, 'simulator.view', <OverviewPage />),
    page(SIMULATOR_PATHS.launch, 'simulator.launch', <LaunchPage />),
    page(`${SIMULATOR_PATHS.launch}/:id`, 'simulator.view', <WorkspacePage />),
    page(SIMULATOR_PATHS.devices, 'simulator.view', <DevicesPage />),
    page(SIMULATOR_PATHS.vault, 'simulator.credentials.view_metadata', <VaultPage />),
    page(SIMULATOR_PATHS.access, 'simulator.credentials.manage_access', <AccessPage />),
    page(SIMULATOR_PATHS.scenarios, 'simulator.view', <ScenariosPage />),
    page(`${SIMULATOR_PATHS.scenarios}/:id`, 'simulator.automation.execute', <ScenarioEditorPage />),
    page(SIMULATOR_PATHS.recordings, 'simulator.recordings.view', <RecordingsPage />),
    page(SIMULATOR_PATHS.editor, 'simulator.video.edit', <VideosPage />),
    page(`${SIMULATOR_PATHS.editor}/:id`, 'simulator.video.edit', <VideoEditorPage />),
    page(SIMULATOR_PATHS.generation, 'simulator.video.edit', <GenerationListPage />),
    page(`${SIMULATOR_PATHS.generation}/:id`, 'simulator.video.edit', <GenerationPage />),
    page(SIMULATOR_PATHS.renders, 'simulator.video.edit', <RendersPage />),
    page(SIMULATOR_PATHS.publishing, 'simulator.video.edit', <PublishingPage />),
    page(SIMULATOR_PATHS.logs, 'simulator.logs.view', <LogsPage />),
    page(SIMULATOR_PATHS.settings, 'simulator.settings.manage', <SettingsPage />),
  ];
}
