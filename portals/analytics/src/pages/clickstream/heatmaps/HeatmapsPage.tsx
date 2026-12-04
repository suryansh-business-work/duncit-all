import ProductFilterBar from '../../product/ProductFilterBar';
import { useProductFilter } from '../../product/useProductFilter';
import ClickstreamPage, { type ClickstreamTab } from '../common/ClickstreamPage';
import { CLICKSTREAM_COPY } from '../copy';
import CompareHeatmapsTab from './CompareHeatmapsTab';
import ComponentHeatmapTab from './ComponentHeatmapTab';
import ScreenHeatmapTab from './ScreenHeatmapTab';

const VIEW = ['clickstream.heatmaps.view'] as const;

/** Analytics › Clickstream & Behaviour › Heatmaps — where people touch, what they see, and how platforms and versions differ. */
export default function ClickstreamHeatmapsPage() {
  const { period, setPeriod, filter } = useProductFilter();
  const tabs: ClickstreamTab[] = [
    { value: 'screens', label: 'analytics.clickstream.heatmaps.tabScreens', permissions: VIEW, render: () => <ScreenHeatmapTab filter={filter} /> },
    { value: 'components', label: 'analytics.clickstream.heatmaps.tabComponents', permissions: VIEW, render: () => <ComponentHeatmapTab filter={filter} /> },
    { value: 'platforms', label: 'analytics.clickstream.heatmaps.tabPlatforms', permissions: VIEW, render: () => <CompareHeatmapsTab key="platform" mode="platform" filter={filter} /> },
    { value: 'versions', label: 'analytics.clickstream.heatmaps.tabVersions', permissions: VIEW, render: () => <CompareHeatmapsTab key="version" mode="version" filter={filter} /> },
  ];
  return (
    <ClickstreamPage
      id="clickstream-heatmaps-page"
      copy={CLICKSTREAM_COPY.heatmaps}
      tabs={tabs}
      actions={<ProductFilterBar value={period} onChange={setPeriod} />}
    />
  );
}
