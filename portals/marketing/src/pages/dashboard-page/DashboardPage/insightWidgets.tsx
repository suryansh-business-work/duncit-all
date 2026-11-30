import type { DashboardWidget } from '@duncit/dashboard';
import type { useTranslation } from '@duncit/app-settings';
import { INBOX_CARDS } from '../../inbox-page/copy';
import InsightsCard from '../InsightsCard';
import WorkloadCard, { type WorkloadRow } from '../WorkloadCard';
import TrendCard from '../TrendCard';
import { DASHBOARD_LINKS, approvalsPath, inboxPath } from '../links';
import type { DashboardTrend, MarketingDashboard } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];

interface Deps {
  board: MarketingDashboard;
  /** Read in the same request as the board, so it is there whenever the board is. */
  trend: DashboardTrend;
  canApprove: boolean;
  t: Translate;
}

/** The Inbox's own All-tab cards, opening the same slices, then the DMs on their tab. */
export const inboxRows = (inbox: MarketingDashboard['inbox'], t: Translate): WorkloadRow[] => [
  ...INBOX_CARDS.map((card) => ({ key: card.view, label: t(card.label), count: inbox[card.field], to: inboxPath(card.view) })),
  { key: 'DMS', label: t('marketing.dashboard.inboxOpenDms'), count: inbox.open_dms, to: DASHBOARD_LINKS.directMessages },
];

/** Posts in the order they move: waiting for a yes, queued, out, and the ones that did not make it. */
export const pipelineRows = (board: MarketingDashboard, canApprove: boolean, t: Translate): WorkloadRow[] => [
  { key: 'approval', label: t('marketing.dashboard.pipelineAwaitingApproval'), count: board.runs.awaiting_approval, to: approvalsPath(canApprove) },
  { key: 'scheduled', label: t('marketing.dashboard.pipelineScheduled'), count: board.social.upcoming, to: DASHBOARD_LINKS.calendar },
  { key: 'published', label: t('marketing.dashboard.pipelinePublished'), count: board.social.published, to: DASHBOARD_LINKS.calendar },
  { key: 'failed', label: t('marketing.dashboard.pipelineFailed'), count: board.social.failed, to: DASHBOARD_LINKS.calendar },
];

/** Fits its content: a list's length is the data's, and a fixed slot would cut it or leave a void. */
const fitted = (id: string, x: number, y: number, w: number, content: DashboardWidget['content']): DashboardWidget => ({
  id,
  bare: true,
  fitContent: true,
  defaultLayout: { x, y, w, h: 6 },
  minW: 3,
  // minH floors the measured height — keep it low or empty states pin a void.
  minH: 2,
  content,
});

/** What needs a person, right under the headline numbers: insights, the Inbox and the publishing queue, then the trend. */
export function buildInsightWidgets({ board, trend, canApprove, t }: Readonly<Deps>): DashboardWidget[] {
  return [
    fitted('insights', 0, 4, 6, <InsightsCard board={board} trend={trend} canApprove={canApprove} />),
    fitted(
      'inbox-workload',
      6,
      4,
      3,
      <WorkloadCard
        title={t('marketing.inbox.title')}
        subtitle={t('marketing.dashboard.inboxSubtitle')}
        rows={inboxRows(board.inbox, t)}
        emptyText={t('marketing.dashboard.inboxEmpty')}
        testId="dashboard-inbox"
      />,
    ),
    fitted(
      'publishing-pipeline',
      9,
      4,
      3,
      <WorkloadCard
        title={t('marketing.dashboard.pipelineTitle')}
        subtitle={t('marketing.dashboard.pipelineSubtitle', { vars: { days: board.days } })}
        rows={pipelineRows(board, canApprove, t)}
        emptyText={t('marketing.dashboard.pipelineEmpty')}
        testId="dashboard-pipeline"
      />,
    ),
    // A fixed-height plot, like Clicks over time: its floor is the chart's own.
    { ...fitted('engagement-trend', 0, 10, 12, <TrendCard trend={trend} />), minW: 4, minH: 4 },
  ];
}
