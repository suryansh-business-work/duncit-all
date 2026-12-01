import { Link as RouterLink } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState, SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CardGrid, KpiGrid, type Kpi } from '../../analytics-shared/AnalyticsLayout';
import { useCompetitorFormat } from '../format';
import { COMPETITORS_ANALYSIS_PATH, COMPETITORS_LIST_PATH, COMPETITORS_SUGGESTIONS_PATH, foundPath, withBusiness } from '../paths';
import type { Dashboard } from '../types';
import BusinessScoresTable from './BusinessScoresTable';
import DashboardCharts from './DashboardCharts';
import RankingTable from './RankingTable';
import TopPostsTable from './TopPostsTable';

interface Props {
  dashboard: Dashboard;
  /** When the business was last read, in words. */
  lastRead: string;
}

function useKpis(dashboard: Dashboard): Kpi[] {
  const { t } = useTranslation();
  const { outOf, number } = useCompetitorFormat();
  const { totals, ranking } = dashboard;
  const own = ranking.find(({ owner }) => owner === 'OWN');
  return [
    { key: 'own', label: t('marketing.competitors.dashboard.kpiOwn'), value: outOf(own?.overall ?? null), hint: t('marketing.competitors.dashboard.kpiOwnHint', { vars: { percent: String(Math.round(own?.coverage_pct ?? 0)) } }) },
    { key: 'competitors', label: t('marketing.competitors.dashboard.kpiCompetitors'), value: number(totals.competitors), hint: t('marketing.competitors.dashboard.kpiCompetitorsHint') },
    { key: 'sources', label: t('marketing.competitors.dashboard.kpiSources'), value: number(totals.sources), hint: t('marketing.competitors.dashboard.kpiSourcesHint', { vars: { count: String(totals.failing_sources) } }) },
    { key: 'new', label: t('marketing.competitors.dashboard.kpiNew'), value: number(totals.new_items), hint: t('marketing.competitors.dashboard.kpiNewHint') },
    { key: 'found', label: t('marketing.competitors.dashboard.kpiFound'), value: number(totals.candidates), hint: t('marketing.competitors.dashboard.kpiFoundHint') },
    { key: 'suggestions', label: t('marketing.competitors.dashboard.kpiSuggestions'), value: number(totals.open_suggestions), hint: t('marketing.competitors.dashboard.kpiSuggestionsHint') },
  ];
}

/** What the last comparison said, and the way to the rest of it. */
function LatestCard({ dashboard }: Readonly<{ dashboard: Dashboard }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const latest = dashboard.latest_analysis;
  const id = dashboard.business?.id;
  return (
    <SectionCard
      title={t('marketing.competitors.dashboard.latestTitle')}
      subtitle={latest?.created_at ? formatDateTime(latest.created_at) : undefined}
      action={
        <DuncitButton size="small" component={RouterLink} to={withBusiness(COMPETITORS_ANALYSIS_PATH, id)}>
          {t('marketing.competitors.dashboard.openComparison')}
        </DuncitButton>
      }
    >
      <Stack spacing={1} data-testid="latest-comparison">
        {latest ? (
          <>
            <Typography variant="subtitle2">{latest.headline}</Typography>
            <Typography variant="body2">{latest.summary}</Typography>
          </>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.competitors.dashboard.latestEmpty')}
          </Typography>
        )}
      </Stack>
    </SectionCard>
  );
}

/** The ways on from the dashboard. */
function NextSteps({ dashboard }: Readonly<{ dashboard: Dashboard }>) {
  const { t } = useTranslation();
  const id = dashboard.business?.id;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <DuncitButton size="small" component={RouterLink} to={withBusiness(COMPETITORS_LIST_PATH, id)}>
        {t('marketing.competitors.dashboard.openList')}
      </DuncitButton>
      <DuncitButton size="small" component={RouterLink} to={withBusiness(COMPETITORS_SUGGESTIONS_PATH, id)}>
        {t('marketing.competitors.dashboard.openSuggestions')}
      </DuncitButton>
      <DuncitButton size="small" component={RouterLink} to={foundPath(id)}>
        {t('marketing.competitors.dashboard.openFound')}
      </DuncitButton>
    </Stack>
  );
}

/** Everything the dashboard shows of one business, under the scores of all of them. */
export default function DashboardBody({ dashboard, lastRead }: Readonly<Props>) {
  const { t } = useTranslation();
  const tiles = useKpis(dashboard);
  const { totals } = dashboard;
  return (
    <Stack spacing={2}>
      <KpiGrid tiles={tiles} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {lastRead}
        </Typography>
        <NextSteps dashboard={dashboard} />
      </Stack>
      <Box data-tour="competitors-scores">
        <SectionCard title={t('marketing.competitors.dashboard.businessesTitle')} subtitle={t('marketing.competitors.dashboard.businessesSubtitle')}>
          <BusinessScoresTable rows={dashboard.businesses} />
        </SectionCard>
      </Box>
      {totals.competitors === 0 ? (
        <EmptyState
          title={t('marketing.competitors.dashboard.emptyTitle')}
          body={t('marketing.competitors.dashboard.emptyBody')}
          action={
            <DuncitButton variant="contained" component={RouterLink} to={withBusiness(COMPETITORS_LIST_PATH, dashboard.business?.id)}>
              {t('marketing.competitors.dashboard.emptyAction')}
            </DuncitButton>
          }
          data-testid="dashboard-empty"
        />
      ) : (
        <>
          <SectionCard title={t('marketing.competitors.dashboard.rankingTitle')} subtitle={t('marketing.competitors.dashboard.rankingSubtitle')}>
            <RankingTable rows={dashboard.ranking} />
          </SectionCard>
          <DashboardCharts dashboard={dashboard} />
          <CardGrid>
            <LatestCard dashboard={dashboard} />
            <SectionCard title={t('marketing.competitors.dashboard.topPostsTitle')} subtitle={t('marketing.competitors.dashboard.topPostsSubtitle')}>
              <TopPostsTable rows={dashboard.top_items} />
            </SectionCard>
          </CardGrid>
        </>
      )}
    </Stack>
  );
}
