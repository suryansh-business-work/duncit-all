import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import type { WebsiteOccasion } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import PreviewTab from '../../website-experience/detail/PreviewTab';
import RecordPage, { type PanelContext } from '../../website-experience/detail/RecordPage';
import LogsTable from '../../website-experience/logs/LogsTable';
import VersionsTab from '../../website-experience/versions/VersionsTab';
import OccasionAnalytics from '../analytics/OccasionAnalytics';
import { WEBSITE_OCCASION, type OccasionData } from '../queries';
import { OCCASION_PAGE_PREFIX, OCCASION_SYSTEM } from '../system';
import OccasionOverviewTab from './OccasionOverviewTab';

type Tab = 'overview' | 'preview' | 'analytics' | 'versions' | 'logs';

function panel(tab: Tab, occasion: WebsiteOccasion, { lifecycle, can }: PanelContext) {
  switch (tab) {
    case 'preview':
      return <PreviewTab system={OCCASION_SYSTEM} record={occasion} pagePrefix={OCCASION_PAGE_PREFIX} />;
    case 'analytics':
      return <OccasionAnalytics id={occasion.id} />;
    case 'versions':
      return <VersionsTab system={OCCASION_SYSTEM} record={occasion} canRollback={can(OCCASION_SYSTEM.permissions.publish) && occasion.status !== 'ARCHIVED'} change={lifecycle.change} />;
    case 'logs':
      return <LogsTable system={OCCASION_SYSTEM} entityId={occasion.id} />;
    default:
      return <OccasionOverviewTab occasion={occasion} />;
  }
}

function OccasionPage({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<OccasionData>(WEBSITE_OCCASION, { variables: { id }, fetchPolicy: 'cache-and-network' });

  return (
    <RecordPage<WebsiteOccasion, Tab>
      system={OCCASION_SYSTEM}
      eyebrow={t('marketing.websiteOccasions.title')}
      backLabel={t('marketing.websiteOccasions.backToList')}
      notFoundText={t('marketing.websiteOccasions.notFound')}
      record={data?.record}
      loading={loading}
      error={error}
      refetch={refetch}
      fallback="overview"
      tabsOf={(can) => [
        { value: 'overview', label: t('marketing.websiteExperience.tab.overview') },
        { value: 'preview', label: t('marketing.websiteExperience.tab.preview') },
        ...(can(OCCASION_SYSTEM.permissions.analytics) ? [{ value: 'analytics' as const, label: t('marketing.websiteExperience.tab.analytics') }] : []),
        { value: 'versions', label: t('marketing.websiteExperience.tab.versions') },
        { value: 'logs', label: t('marketing.websiteExperience.tab.logs') },
      ]}
      panel={panel}
    />
  );
}

/** One website occasion: where it stands, what it shows, its figures, its versions and its log. */
export default function WebsiteOccasionDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  // A page of its own for each record: the address changes inside a React transition, and a query read
  // straight from it would go back and forth between two records until the move is done.
  return <OccasionPage key={id} id={id} />;
}
