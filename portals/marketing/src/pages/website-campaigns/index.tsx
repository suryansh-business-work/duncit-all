import type { WebsiteCampaign } from '@duncit/gql-types';
import type { DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import ExperienceCalendar from '../website-experience/calendar/ExperienceCalendar';
import ExperiencePage, { NoAccess } from '../website-experience/ExperiencePage';
import RecordTable from '../website-experience/list/RecordTable';
import LogsTable from '../website-experience/logs/LogsTable';
import type { Permissions } from '../website-experience/useExperience';
import CampaignAnalytics from './analytics/CampaignAnalytics';
import { campaignColumns } from './list/campaign-columns';
import CampaignOverview from './overview/CampaignOverview';
import PlacementsTab from './placements/PlacementsTab';
import { WEBSITE_CAMPAIGNS_TABLE } from './queries';
import { CAMPAIGN_SYSTEM } from './system';
import CampaignTemplates from './templates/CampaignTemplates';

type Tab = 'overview' | 'all' | 'calendar' | 'placements' | 'templates' | 'analytics' | 'logs';

const tabItems = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'overview', label: t('marketing.websiteExperience.tab.overview') },
  { value: 'all', label: t('marketing.websiteCampaigns.tab.all') },
  { value: 'calendar', label: t('marketing.websiteExperience.tab.calendar') },
  { value: 'placements', label: t('marketing.websiteCampaigns.tab.placements') },
  { value: 'templates', label: t('marketing.websiteExperience.tab.templates') },
  { value: 'analytics', label: t('marketing.websiteExperience.tab.analytics') },
  { value: 'logs', label: t('marketing.websiteExperience.tab.logs') },
];

function AllCampaigns({ can }: Readonly<{ can: Permissions['can'] }>) {
  const { t } = useTranslation();
  return (
    <RecordTable<WebsiteCampaign>
      system={CAMPAIGN_SYSTEM}
      query={WEBSITE_CAMPAIGNS_TABLE}
      resultKey="websiteCampaignsTable"
      label={t('marketing.websiteCampaigns.tab.all')}
      emptyText={t('marketing.websiteCampaigns.list.empty')}
      searchPlaceholder={t('marketing.websiteCampaigns.list.search')}
      columnsOf={campaignColumns}
      can={can}
    />
  );
}

function panel(tab: Tab, can: Permissions['can']) {
  switch (tab) {
    case 'all':
      return <AllCampaigns can={can} />;
    case 'calendar':
      return <ExperienceCalendar system={CAMPAIGN_SYSTEM} />;
    case 'placements':
      return <PlacementsTab />;
    case 'templates':
      return <CampaignTemplates canCreate={can(CAMPAIGN_SYSTEM.permissions.create)} />;
    case 'analytics':
      return can(CAMPAIGN_SYSTEM.permissions.analytics) ? <CampaignAnalytics /> : <NoAccess />;
    case 'logs':
      return <LogsTable system={CAMPAIGN_SYSTEM} />;
    default:
      return <CampaignOverview can={can} />;
  }
}

/** Marketing › Campaigns › Website Campaigns: promotions on the four Duncit websites. */
export default function WebsiteCampaignsPage() {
  const { t } = useTranslation();
  return (
    <ExperiencePage<Tab>
      system={CAMPAIGN_SYSTEM}
      title={t('marketing.websiteCampaigns.title')}
      subtitle={t('marketing.websiteCampaigns.subtitle')}
      summary={t('marketing.websiteCampaigns.introSummary')}
      steps={[t('marketing.websiteCampaigns.introStep1'), t('marketing.websiteCampaigns.introStep2'), t('marketing.websiteCampaigns.introStep3')]}
      createLabel={t('marketing.websiteCampaigns.newTitle')}
      items={tabItems(t)}
      fallback="overview"
      panel={panel}
    />
  );
}
