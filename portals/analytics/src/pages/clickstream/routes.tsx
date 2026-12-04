import type { ReactElement } from 'react';
import ClickstreamActivityPage from './activity/ActivityPage';
import ClickstreamConfigurationPage from './configuration/ConfigurationPage';
import { CLICKSTREAM_PATHS } from './copy';
import ClickstreamDataPage from './data/DataPage';
import ClickstreamHeatmapsPage from './heatmaps/HeatmapsPage';
import ClickstreamIntelligencePage from './intelligence/IntelligencePage';
import ClickstreamOverviewPage from './overview/OverviewPage';
import ClickstreamSchedulerPage from './scheduler/SchedulerPage';
import ClickstreamSessionsPage from './sessions/SessionsPage';

/** Analytics › Clickstream & Behaviour: eight pages, each a route of its own with its tabs in the URL. */
export const CLICKSTREAM_ROUTES: ReadonlyArray<{ path: string; element: ReactElement }> = [
  { path: CLICKSTREAM_PATHS.overview, element: <ClickstreamOverviewPage /> },
  { path: CLICKSTREAM_PATHS.activity, element: <ClickstreamActivityPage /> },
  { path: CLICKSTREAM_PATHS.heatmaps, element: <ClickstreamHeatmapsPage /> },
  { path: CLICKSTREAM_PATHS.sessions, element: <ClickstreamSessionsPage /> },
  { path: CLICKSTREAM_PATHS.intelligence, element: <ClickstreamIntelligencePage /> },
  { path: CLICKSTREAM_PATHS.data, element: <ClickstreamDataPage /> },
  { path: CLICKSTREAM_PATHS.configuration, element: <ClickstreamConfigurationPage /> },
  { path: CLICKSTREAM_PATHS.scheduler, element: <ClickstreamSchedulerPage /> },
];
