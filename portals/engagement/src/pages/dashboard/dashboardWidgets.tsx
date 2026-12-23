import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import GroupsIcon from '@mui/icons-material/Groups';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import PhoneMissedIcon from '@mui/icons-material/PhoneMissed';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import EmojiPeopleIcon from '@mui/icons-material/EmojiPeople';
import StorefrontIcon from '@mui/icons-material/Storefront';
import Diversity3Icon from '@mui/icons-material/Diversity3';
import SellIcon from '@mui/icons-material/Sell';
import type { DashboardWidget } from '@duncit/dashboard';
import type { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import type { EngagementKindStats } from '@duncit/gql-types';
import CountBars from '../../components/charts/CountBars';
import type { DashboardData } from '../../lib/queries';
import type { EngagementFormat } from '../../lib/format';
import { KIND_TAB_LABEL } from '../../lib/labels';

type Translate = ReturnType<typeof useTranslation>['t'];
type Dashboard = DashboardData['engagementDashboard'];

const KIND_ICON: Record<string, ReactNode> = {
  HOST: <EmojiPeopleIcon fontSize="small" />,
  VENUE: <StorefrontIcon fontSize="small" />,
  CLUB_ADMIN: <Diversity3Icon fontSize="small" />,
  BRAND: <SellIcon fontSize="small" />,
};

/** A number tile: three columns wide, four to a row. */
const tile = (id: string, index: number, content: ReactNode): DashboardWidget => ({
  id,
  bare: true,
  defaultLayout: { x: (index % 4) * 3, y: Math.floor(index / 4) * 2, w: 3, h: 2 },
  minW: 2,
  minH: 2,
  content,
});

const kindLabel = (t: Translate, stats: EngagementKindStats) => t(KIND_TAB_LABEL[stats.kind as keyof typeof KIND_TAB_LABEL]);

/** Totals for every partner, then one tile per kind with the number that matters for it. */
function tiles(d: Dashboard, t: Translate, format: EngagementFormat): DashboardWidget[] {
  const { total } = d;
  const totals = [
    <StatCard key="partners" sx={{ height: '100%' }} icon={<GroupsIcon fontSize="small" />} label={t('engagement.dashboard.partners')} value={format.count(total.partners)} />,
    <StatCard
      key="inactive"
      sx={{ height: '100%' }}
      icon={<PersonOffIcon fontSize="small" />}
      label={t('engagement.dashboard.inactive')}
      value={format.count(total.inactive)}
      valueColor="error.main"
      hint={
        <RouterLink to="/partners?inactive=1" data-testid="engagement-open-inactive">
          {t('engagement.dashboard.inactiveHint', { vars: { days: d.inactive_after_days } })}
        </RouterLink>
      }
    />,
    <StatCard
      key="never"
      sx={{ height: '100%' }}
      icon={<PhoneMissedIcon fontSize="small" />}
      label={t('engagement.dashboard.neverContacted')}
      value={format.count(total.never_contacted)}
      hint={t('engagement.dashboard.neverContactedHint')}
    />,
    <StatCard key="tickets" sx={{ height: '100%' }} icon={<SupportAgentIcon fontSize="small" />} label={t('engagement.dashboard.openTickets')} value={format.count(total.open_tickets)} />,
  ];
  const kinds = d.kinds.map((stats) => (
    <StatCard
      key={stats.kind}
      testId={`engagement-kind-${stats.kind}`}
      sx={{ height: '100%' }}
      icon={KIND_ICON[stats.kind]}
      label={kindLabel(t, stats)}
      value={format.count(stats.partners)}
      hint={
        stats.kind === 'BRAND'
          ? t('engagement.dashboard.unitsHint', { vars: { units: format.count(stats.units_sold), inactive: format.count(stats.inactive) } })
          : t('engagement.dashboard.podsHint', { vars: { pods: format.count(stats.pods_total), inactive: format.count(stats.inactive) } })
      }
    />
  ));
  return [...totals, ...kinds].map((content, index) => tile(`tile-${index}`, index, content));
}

/** The dashboard's panels: the number tiles, then partners by kind and pods by kind as charts. */
export function buildEngagementWidgets(d: Dashboard, t: Translate, format: EngagementFormat): DashboardWidget[] {
  const podKinds = d.kinds.filter((stats) => stats.kind !== 'BRAND');
  const chartRow = Math.ceil((4 + d.kinds.length) / 4) * 2;
  const byKindTitle = t('engagement.dashboard.byKind');
  const podsTitle = t('engagement.dashboard.podsByKind');
  return [
    ...tiles(d, t, format),
    {
      id: 'partners-by-kind',
      title: byKindTitle,
      subtitle: t('engagement.dashboard.byKindHint'),
      defaultLayout: { x: 0, y: chartRow, w: 6, h: 5 },
      minW: 4,
      minH: 4,
      content: (
        <CountBars
          fill
          ariaLabel={byKindTitle}
          labels={d.kinds.map((stats) => kindLabel(t, stats))}
          series={[
            { label: t('engagement.dashboard.active'), data: d.kinds.map((stats) => Math.max(stats.partners - stats.inactive, 0)) },
            { label: t('engagement.dashboard.inactive'), data: d.kinds.map((stats) => stats.inactive) },
          ]}
        />
      ),
    },
    {
      id: 'pods-by-kind',
      title: podsTitle,
      subtitle: t('engagement.dashboard.podsByKindHint'),
      defaultLayout: { x: 6, y: chartRow, w: 6, h: 5 },
      minW: 4,
      minH: 4,
      content: (
        <CountBars
          fill
          ariaLabel={podsTitle}
          labels={podKinds.map((stats) => kindLabel(t, stats))}
          series={[
            { label: t('engagement.col.podsTotal'), data: podKinds.map((stats) => stats.pods_total) },
            { label: t('engagement.col.podsConducted'), data: podKinds.map((stats) => stats.pods_conducted) },
            { label: t('engagement.col.podsLast30'), data: podKinds.map((stats) => stats.pods_last_30d) },
          ]}
        />
      ),
    },
  ];
}
