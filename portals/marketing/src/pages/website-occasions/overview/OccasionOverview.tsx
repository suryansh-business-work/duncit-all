import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack } from '@mui/material';
import type { WebsiteOccasion, WebsiteOccasionOverview } from '@duncit/gql-types';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid } from '../../analytics-shared/AnalyticsLayout';
import HealthCard from '../../website-experience/overview/HealthCard';
import RecordListCard from '../../website-experience/overview/RecordListCard';
import SafetyCard from '../../website-experience/safeguards/SafetyCard';
import type { Permissions } from '../../website-experience/useExperience';
import { WEBSITE_OCCASION_OVERVIEW, type OccasionOverviewData } from '../queries';
import { OCCASION_SYSTEM } from '../system';

function Tiles({ overview }: Readonly<{ overview: WebsiteOccasionOverview }>) {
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
        { key: 'eligible', label: t('marketing.websiteOccasions.figure.eligible'), value: count(overview.eligible_visits_30d), hint: days },
        { key: 'impressions', label: t('marketing.websiteOccasions.figure.impressions'), value: count(overview.impressions_30d), hint: days },
        { key: 'interactions', label: t('marketing.websiteOccasions.figure.interactions'), value: count(overview.interactions_30d), hint: days },
      ]}
    />
  );
}

/** How website occasions stand: how many there are of each, what shows now and what comes. */
export default function OccasionOverview({ can }: Readonly<{ can: Permissions['can'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, error } = useQuery<OccasionOverviewData>(WEBSITE_OCCASION_OVERVIEW, { fetchPolicy: 'cache-and-network' });
  const overview = data?.websiteOccasionOverview;
  const ends = ({ current_window: current }: WebsiteOccasion) => (current ? t('marketing.websiteExperience.overview.ends', { vars: { time: formatDateTime(current.ends_at) } }) : '');
  const starts = ({ current_window: current }: WebsiteOccasion) => (current ? t('marketing.websiteExperience.overview.starts', { vars: { time: formatDateTime(current.starts_at) } }) : '');
  const { path } = OCCASION_SYSTEM;

  return (
    <Stack spacing={2}>
      <SafetyCard system={OCCASION_SYSTEM} canSwitch={can('EMERGENCY_SWITCH')} />
      {error && !overview && <Alert severity="error">{parseApiError(error)}</Alert>}
      {!overview && !error && <Skeleton variant="rectangular" height={240} sx={{ borderRadius: 1 }} data-testid="overview-loading" />}
      {overview && (
        <>
          <Tiles overview={overview} />
          <CardGrid>
            <RecordListCard title={t('marketing.websiteExperience.overview.running')} emptyText={t('marketing.websiteOccasions.overview.noneRunning')} records={overview.running} path={path} noteOf={ends} />
            <RecordListCard title={t('marketing.websiteExperience.overview.upcoming')} emptyText={t('marketing.websiteOccasions.overview.noneUpcoming')} records={overview.upcoming} path={path} noteOf={starts} />
          </CardGrid>
        </>
      )}
      <HealthCard />
    </Stack>
  );
}
