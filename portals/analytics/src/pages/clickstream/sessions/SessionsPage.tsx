import ProductFilterBar from '../../product/ProductFilterBar';
import { useProductFilter } from '../../product/useProductFilter';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import SessionsTable from '../common/SessionsTable';
import { CLICKSTREAM_COPY } from '../copy';
import RecordingsTab from './RecordingsTab';
import ReplayTab from './ReplayTab';
import SimulatorTab from './SimulatorTab';

/** Analytics › Clickstream & Behaviour › Sessions & Recordings — replays, screen recordings, error sessions and the simulator. */
export default function ClickstreamSessionsPage() {
  const { period, setPeriod, filter } = useProductFilter();
  const tabs: ClickstreamTab[] = [
    { value: 'replay', label: 'analytics.clickstream.sessions.tabReplay', permissions: ['clickstream.replays.view'], render: () => <ReplayTab filter={filter} /> },
    { value: 'recordings', label: 'analytics.clickstream.sessions.tabRecordings', permissions: ['clickstream.recordings.view'], render: () => <RecordingsTab filter={filter} /> },
    {
      value: 'errors',
      label: 'analytics.clickstream.sessions.tabErrors',
      permissions: ['clickstream.analytics.global.view'],
      render: () => <SessionsTable tableId="clickstream-error-sessions" filter={filter} fixedFlags={{ has_errors: true }} toggles={['has_replay']} />,
    },
    {
      value: 'simulator',
      label: 'analytics.clickstream.sessions.tabSimulator',
      permissions: ['clickstream.simulator.access'],
      render: (access) => <SimulatorTab filter={filter} canExport={access.can('clickstream.export')} />,
    },
  ];
  return (
    <ClickstreamPage
      id="clickstream-sessions-page"
      copy={CLICKSTREAM_COPY.sessions}
      tabs={tabs}
      actions={<ProductFilterBar value={period} onChange={setPeriod} />}
    />
  );
}
