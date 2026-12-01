import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import type { WebsiteCampaign } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import PreviewTab from '../../website-experience/detail/PreviewTab';
import RecordPage, { type PanelContext } from '../../website-experience/detail/RecordPage';
import LogsTable from '../../website-experience/logs/LogsTable';
import VersionsTab from '../../website-experience/versions/VersionsTab';
import CampaignAnalytics from '../analytics/CampaignAnalytics';
import LeadsTable from '../leads/LeadsTable';
import { WEBSITE_CAMPAIGN, type CampaignData } from '../queries';
import { CAMPAIGN_PAGE_PREFIX, CAMPAIGN_SYSTEM } from '../system';
import CampaignOverviewTab from './CampaignOverviewTab';

type Tab = 'overview' | 'preview' | 'leads' | 'analytics' | 'versions' | 'logs';

function panel(tab: Tab, campaign: WebsiteCampaign, { lifecycle, can }: PanelContext) {
  const { publish } = CAMPAIGN_SYSTEM.permissions;
  switch (tab) {
    case 'preview':
      return <PreviewTab system={CAMPAIGN_SYSTEM} record={campaign} pagePrefix={CAMPAIGN_PAGE_PREFIX} />;
    case 'leads':
      return <LeadsTable campaignId={campaign.id} />;
    case 'analytics':
      return <CampaignAnalytics id={campaign.id} />;
    case 'versions':
      return <VersionsTab system={CAMPAIGN_SYSTEM} record={campaign} canRollback={can(publish) && campaign.status !== 'ARCHIVED'} change={lifecycle.change} />;
    case 'logs':
      return <LogsTable system={CAMPAIGN_SYSTEM} entityId={campaign.id} />;
    default:
      return <CampaignOverviewTab campaign={campaign} canPick={can(publish) && campaign.status !== 'ARCHIVED'} busy={lifecycle.busy} change={lifecycle.change} />;
  }
}

function CampaignPage({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<CampaignData>(WEBSITE_CAMPAIGN, { variables: { id }, fetchPolicy: 'cache-and-network' });

  return (
    <RecordPage<WebsiteCampaign, Tab>
      system={CAMPAIGN_SYSTEM}
      eyebrow={t('marketing.websiteCampaigns.title')}
      backLabel={t('marketing.websiteCampaigns.backToList')}
      notFoundText={t('marketing.websiteCampaigns.notFound')}
      record={data?.record}
      loading={loading}
      error={error}
      refetch={refetch}
      fallback="overview"
      tabsOf={(can) => [
        { value: 'overview', label: t('marketing.websiteExperience.tab.overview') },
        { value: 'preview', label: t('marketing.websiteExperience.tab.preview') },
        ...(can(CAMPAIGN_SYSTEM.permissions.analytics)
          ? [
              { value: 'leads' as const, label: t('marketing.websiteCampaigns.tab.leads') },
              { value: 'analytics' as const, label: t('marketing.websiteExperience.tab.analytics') },
            ]
          : []),
        { value: 'versions', label: t('marketing.websiteExperience.tab.versions') },
        { value: 'logs', label: t('marketing.websiteExperience.tab.logs') },
      ]}
      panel={panel}
    />
  );
}

/** One website campaign: where it stands, what it shows, the leads it made, its figures, its versions and its log. */
export default function WebsiteCampaignDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  // A page of its own for each record: the address changes inside a React transition, and a query read
  // straight from it would go back and forth between two records until the move is done.
  return <CampaignPage key={id} id={id} />;
}
