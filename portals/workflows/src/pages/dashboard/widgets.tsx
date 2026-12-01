import type { DashboardWidget } from '@duncit/dashboard';
import type { Translate } from '@duncit/shell';
import type { Dashboard, Day } from '../../lib/types';
import { ApprovalsList, FailuresList, RunningList, TopList, UpcomingList } from './lists';
import KpiStrip from './KpiStrip';
import { RunsChart, TimeChart } from './charts';

interface Options {
  dashboard: Dashboard;
  days: readonly Day[];
  t: Translate;
}

/** The panels of the dashboard, in the order they read. Their ids are what a saved arrangement refers to. */
export function buildWidgets({ dashboard, days, t }: Options): DashboardWidget[] {
  const half = { w: 6, h: 4 };
  const third = { w: 4, h: 4 };
  return [
    { id: 'kpis', bare: true, fitContent: true, defaultLayout: { x: 0, y: 0, w: 12, h: 3 }, minW: 4, minH: 2, content: <KpiStrip dashboard={dashboard} /> },
    { id: 'runs-chart', title: t('workflows.dashboard.runsChart'), defaultLayout: { x: 0, y: 3, ...half }, minW: 4, minH: 3, content: <RunsChart days={days} totals={dashboard.totals} /> },
    { id: 'time-chart', title: t('workflows.dashboard.timeChart'), defaultLayout: { x: 6, y: 3, ...half }, minW: 4, minH: 3, content: <TimeChart days={days} /> },
    { id: 'running', title: t('workflows.dashboard.runningNow'), defaultLayout: { x: 0, y: 7, ...third }, minW: 3, minH: 3, content: <RunningList rows={dashboard.running} /> },
    { id: 'approvals', title: t('workflows.dashboard.approvals'), defaultLayout: { x: 4, y: 7, ...third }, minW: 3, minH: 3, content: <ApprovalsList rows={dashboard.waiting} /> },
    { id: 'upcoming', title: t('workflows.dashboard.upcoming'), defaultLayout: { x: 8, y: 7, ...third }, minW: 3, minH: 3, content: <UpcomingList rows={dashboard.upcoming} /> },
    { id: 'top', title: t('workflows.dashboard.top'), defaultLayout: { x: 0, y: 11, ...half }, minW: 3, minH: 3, content: <TopList rows={dashboard.top_workflows} /> },
    { id: 'failures', title: t('workflows.dashboard.failures'), defaultLayout: { x: 6, y: 11, ...half }, minW: 3, minH: 3, content: <FailuresList rows={dashboard.failure_causes} /> },
  ];
}
