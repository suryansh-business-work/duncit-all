import { Box } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import type { PortalTourStep } from '@duncit/ui';
import CompetitorsLayout from '../CompetitorsLayout';
import { useBusinesses } from '../useBusinesses';
import FoundTab from './FoundTab';
import TrackedTab from './TrackedTab';

type Tab = 'tracked' | 'found';

const tabItems = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'tracked', label: t('marketing.competitors.list.tabTracked') },
  { value: 'found', label: t('marketing.competitors.list.tabFound') },
];

const tour = (t: Translate): PortalTourStep[] => [
  { anchor: 'competitors-tabs', title: t('marketing.competitors.tour.tabsTitle'), body: t('marketing.competitors.tour.tabsBody') },
  { anchor: 'competitors-business', title: t('marketing.competitors.tour.businessTitle'), body: t('marketing.competitors.tour.businessBody') },
];

/** Marketing › Competitors › All Competitors: who is tracked, and who a search of the internet found. */
export default function CompetitorsListPage() {
  const { t } = useTranslation();
  const state = useBusinesses();
  const tabs = useTabParam<Tab>({ items: tabItems(t), fallback: 'tracked' });
  return (
    <CompetitorsLayout
      id="list"
      title={t('marketing.competitors.list.title')}
      subtitle={t('marketing.competitors.list.subtitle')}
      summary={t('marketing.competitors.list.introSummary')}
      steps={[t('marketing.competitors.list.introStep1'), t('marketing.competitors.list.introStep2'), t('marketing.competitors.list.introStep3')]}
      tour={tour(t)}
      state={state}
    >
      <Box data-tour="competitors-tabs">
        <DuncitTabs {...tabs} idPrefix="competitors" variant="scrollable" scrollButtons="auto" />
      </Box>
      <Box {...tabPanelProps('competitors', tabs.value)}>
        {state.business && tabs.value === 'tracked' && <TrackedTab business={state.business} businesses={state.businesses} />}
        {state.business && tabs.value === 'found' && <FoundTab business={state.business} />}
      </Box>
    </CompetitorsLayout>
  );
}
