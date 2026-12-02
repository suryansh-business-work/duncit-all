import ProductFilterBar from '../../product/ProductFilterBar';
import { useProductFilter } from '../../product/useProductFilter';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import { CLICKSTREAM_COPY } from '../copy';
import AdoptionTab from './AdoptionTab';
import AttributionTab from './AttributionTab';
import DropoffTab from './DropoffTab';
import FunnelTab from './FunnelTab';
import InsightsTab from './InsightsTab';
import PredictionsTab from './PredictionsTab';
import RetentionTab from './RetentionTab';
import RootCauseTab from './RootCauseTab';
import UxQualityTab from './UxQualityTab';

const VIEW = ['clickstream.analytics.global.view'] as const;

/** Analytics › Clickstream & Behaviour › Funnels & Intelligence. */
export default function ClickstreamIntelligencePage() {
  const { period, setPeriod, filter } = useProductFilter();
  const tabs: ClickstreamTab[] = [
    { value: 'funnels', label: 'analytics.clickstream.intelligence.tabFunnels', permissions: VIEW, render: () => <FunnelTab filter={filter} /> },
    { value: 'dropoff', label: 'analytics.clickstream.intelligence.tabDropoff', permissions: VIEW, render: () => <DropoffTab filter={filter} /> },
    { value: 'insights', label: 'analytics.clickstream.intelligence.tabInsights', permissions: VIEW, render: () => <InsightsTab filter={filter} /> },
    { value: 'adoption', label: 'analytics.clickstream.intelligence.tabAdoption', permissions: VIEW, render: () => <AdoptionTab filter={filter} /> },
    { value: 'retention', label: 'analytics.clickstream.intelligence.tabRetention', permissions: VIEW, render: () => <RetentionTab filter={filter} /> },
    { value: 'attribution', label: 'analytics.clickstream.intelligence.tabAttribution', permissions: VIEW, render: () => <AttributionTab filter={filter} /> },
    { value: 'ux', label: 'analytics.clickstream.intelligence.tabUx', permissions: VIEW, render: () => <UxQualityTab filter={filter} /> },
    { value: 'root-cause', label: 'analytics.clickstream.intelligence.tabRootCause', permissions: VIEW, render: () => <RootCauseTab filter={filter} /> },
    { value: 'predictions', label: 'analytics.clickstream.intelligence.tabPredictions', permissions: VIEW, render: () => <PredictionsTab filter={filter} /> },
  ];
  return (
    <ClickstreamPage
      id="clickstream-intelligence-page"
      copy={CLICKSTREAM_COPY.intelligence}
      tabs={tabs}
      actions={<ProductFilterBar value={period} onChange={setPeriod} />}
    />
  );
}
