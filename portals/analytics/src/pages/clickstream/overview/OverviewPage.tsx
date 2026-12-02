import ProductFilterBar from '../../product/ProductFilterBar';
import { useProductFilter } from '../../product/useProductFilter';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import { CLICKSTREAM_COPY } from '../copy';
import OverviewSummary from './OverviewSummary';
import TrackingHealth from './TrackingHealth';

/** Analytics › Clickstream & Behaviour › Overview — the period at a glance, and whether tracking is healthy. */
export default function ClickstreamOverviewPage() {
  const { period, setPeriod, filter } = useProductFilter();
  const tabs: ClickstreamTab[] = [
    {
      value: 'summary',
      label: 'analytics.clickstream.overview.tabSummary',
      permissions: ['clickstream.analytics.global.view'],
      render: () => <OverviewSummary filter={filter} />,
    },
    {
      value: 'health',
      label: 'analytics.clickstream.overview.tabHealth',
      permissions: ['clickstream.analytics.global.view'],
      render: () => <TrackingHealth />,
    },
  ];
  return (
    <ClickstreamPage
      id="clickstream-overview-page"
      copy={CLICKSTREAM_COPY.overview}
      tabs={tabs}
      actions={<ProductFilterBar value={period} onChange={setPeriod} />}
    />
  );
}
