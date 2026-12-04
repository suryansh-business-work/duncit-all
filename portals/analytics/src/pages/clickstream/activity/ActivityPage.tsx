import { useNavigate } from 'react-router';
import ProductFilterBar from '../../product/ProductFilterBar';
import { useProductFilter } from '../../product/useProductFilter';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import SessionsTable from '../common/SessionsTable';
import { CLICKSTREAM_COPY, CLICKSTREAM_PATHS } from '../copy';
import EventExplorerTab from './EventExplorerTab';
import GlobalActivityTab from './GlobalActivityTab';
import JourneysTab from './JourneysTab';
import LiveActivityTab from './LiveActivityTab';
import UserActivityTab from './UserActivityTab';

/** Analytics › Clickstream & Behaviour › Activity Explorer — live, per person, everybody, raw events, paths and sessions. */
export default function ClickstreamActivityPage() {
  const navigate = useNavigate();
  const { period, setPeriod, filter } = useProductFilter();
  const tabs: ClickstreamTab[] = [
    {
      value: 'live',
      label: 'analytics.clickstream.activity.tabLive',
      permissions: ['clickstream.analytics.global.view'],
      render: () => <LiveActivityTab filter={filter} />,
    },
    {
      value: 'user',
      label: 'analytics.clickstream.activity.tabUser',
      permissions: ['clickstream.analytics.user.view'],
      render: () => <UserActivityTab filter={filter} />,
    },
    {
      value: 'global',
      label: 'analytics.clickstream.activity.tabGlobal',
      permissions: ['clickstream.analytics.global.view'],
      render: () => <GlobalActivityTab filter={filter} />,
    },
    {
      value: 'events',
      label: 'analytics.clickstream.activity.tabEvents',
      permissions: ['clickstream.analytics.global.view'],
      render: (access) => <EventExplorerTab filter={filter} canExport={access.can('clickstream.export')} />,
    },
    {
      value: 'journeys',
      label: 'analytics.clickstream.activity.tabJourneys',
      permissions: ['clickstream.analytics.global.view'],
      render: (access) => <JourneysTab filter={filter} canViewPerson={access.can('clickstream.analytics.user.view')} />,
    },
    {
      value: 'sessions',
      label: 'analytics.clickstream.activity.tabSessions',
      permissions: ['clickstream.analytics.global.view'],
      render: (access) => (
        <SessionsTable
          tableId="clickstream-activity-sessions"
          filter={filter}
          toggles={['has_replay', 'has_errors', 'has_frustration']}
          onPick={
            access.can('clickstream.replays.view')
              ? (row) => navigate(`${CLICKSTREAM_PATHS.sessions}?selectedtab=replay&session=${encodeURIComponent(row.session_id)}`)
              : undefined
          }
        />
      ),
    },
  ];
  return (
    <ClickstreamPage
      id="clickstream-activity-page"
      copy={CLICKSTREAM_COPY.activity}
      tabs={tabs}
      actions={<ProductFilterBar value={period} onChange={setPeriod} />}
    />
  );
}
