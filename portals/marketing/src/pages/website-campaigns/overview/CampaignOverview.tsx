import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack } from '@mui/material';
import type { WebsiteCampaign, WebsiteCampaignOverview } from '@duncit/gql-types';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid } from '../../analytics-shared/AnalyticsLayout';
import HealthCard from '../../website-experience/overview/HealthCard';
import RecordListCard from '../../website-experience/overview/RecordListCard';
import SafetyCard from '../../website-experience/safeguards/SafetyCard';
import type { Permissions } from '../../website-experience/useExperience';
import { WEBSITE_CAMPAIGN_OVERVIEW, type CampaignOverviewData } from '../queries';
import { CAMPAIGN_SYSTEM } from '../system';

function Tiles({ overview }: Readonly<{ overview: WebsiteCampaignOverview }>) {
  const { t, locale } = useTranslation();
  const count = (value: number) => value.toLocaleString(locale);
  const counted = t('marketing.websiteExperience.overview.countHint');
  const days = t('marketing.websiteExperience.overview.daysHint');
  return (
    <KpiGrid
      tiles={[
        { key: 'active', label: t('marketing.websiteExperience.status.active'), value: count(overview.active), hint: counted },
        { key: 'scheduled', label: t('marketing.websiteExperience.status.scheduled'), value: count(overview.scheduled), hint: counted },
        { key: 'draft', label: t('marketing.websiteExperience.status.draft'), value: count(overview.draft), hint: counted },
        { key: 'paused', label: t('marketing.websiteExperience.status.paused'), value: count(overview.paused), hint: counted },
        { key: 'expired', label: t('marketing.websiteExperience.status.expired'), value: count(overview.expired), hint: counted },
        { key: 'archived', label: t('marketing.websiteExperience.status.archived'), value: count(overview.archived), hint: counted },
        { key: 'impressions', label: t('marketing.websiteCampaigns.figure.impressions'), value: count(overview.impressions_30d), hint: days },
        { key: 'clicks', label: t('marketing.websiteCampaigns.figure.clicks'), value: count(overview.clicks_30d), hint: days },
        { key: 'conversions', label: t('marketing.websiteCampaigns.figure.conversions'), value: count(overview.conversions_30d), hint: days },
      ]}
    />
  );
}

/** How website campaigns stand: how many there are of each, what runs, what comes and what ends next. */
export default function CampaignOverview({ can }: Readonly<{ can: Permissions['can'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, error } = useQuery<CampaignOverviewData>(WEBSITE_CAMPAIGN_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const overview = data?.websiteCampaignOverview;
  const ends = ({ ends_at }: WebsiteCampaign) => (ends_at ? t('marketing.websiteExperience.overview.ends', { vars: { time: formatDateTime(ends_at) } }) : t('marketing.websiteCampaigns.form.runsOn'));
  const starts = ({ starts_at }: WebsiteCampaign) => (starts_at ? t('marketing.websiteExperience.overview.starts', { vars: { time: formatDateTime(starts_at) } }) : '');
  const { path } = CAMPAIGN_SYSTEM;

  return (
    <Stack spacing={2}>
      <SafetyCard system={CAMPAIGN_SYSTEM} canSwitch={can('EMERGENCY_SWITCH')} />
      {error && !overview && <Alert severity="error">{parseApiError(error)}</Alert>}
      {!overview && !error && <Skeleton variant="rectangular" height={240} sx={{ borderRadius: 1 }} data-testid="overview-loading" />}
      {overview && (
        <>
          <Tiles overview={overview} />
          <CardGrid>
            <RecordListCard title={t('marketing.websiteExperience.overview.running')} emptyText={t('marketing.websiteCampaigns.overview.noneRunning')} records={overview.running} path={path} noteOf={ends} />
            <RecordListCard title={t('marketing.websiteExperience.overview.upcoming')} emptyText={t('marketing.websiteCampaigns.overview.noneUpcoming')} records={overview.upcoming} path={path} noteOf={starts} />
            <RecordListCard title={t('marketing.websiteCampaigns.overview.ending')} emptyText={t('marketing.websiteCampaigns.overview.noneEnding')} records={overview.ending} path={path} noteOf={ends} />
          </CardGrid>
        </>
      )}
      <HealthCard />
    </Stack>
  );
}
