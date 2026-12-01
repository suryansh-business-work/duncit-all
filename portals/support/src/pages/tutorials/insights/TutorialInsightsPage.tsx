import { useQuery } from '@apollo/client/react';
import { Grid, Stack } from '@mui/material';
import { DistributionCard, PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { TUTORIAL_INSIGHTS, type TutorialInsightsData } from '../queries';
import DailyChart from './DailyChart';
import InsightFilterBar from './InsightFilterBar';
import InsightKpis from './InsightKpis';
import InsightsTable from './InsightsTable';
import { useInsightFilters } from './useInsightFilters';

/** Support → Learnings → Insights: how many members watched, shared, saved and rated the videos. */
export default function TutorialInsightsPage() {
  const { t } = useTranslation();
  const filters = useInsightFilters();
  const { data, loading, error } = useQuery<TutorialInsightsData>(TUTORIAL_INSIGHTS, {
    variables: { ...filters.range, tutorial_id: filters.tutorialId || null },
    fetchPolicy: 'cache-and-network',
  });
  const report = data?.tutorialInsights;
  const languageLabel = (key: string) =>
    key === 'hi' ? t('support.tutorials.languageHindi') : t('support.tutorials.languageEnglish');

  return (
    <Stack spacing={2}>
      <PageHeader
        title={t('support.tutorialInsights.title')}
        subtitle={t('support.tutorialInsights.subtitle')}
        actions={
          <InsightFilterBar
            days={filters.days}
            tutorialId={filters.tutorialId}
            onDays={filters.setDays}
            onTutorial={filters.setTutorialId}
          />
        }
      />
      {report ? (
        <>
          <InsightKpis report={report} />
          <DailyChart daily={report.daily} />
          <SectionCard title={t('support.tutorialInsights.topTitle')}>
            <InsightsTable rows={report.top_tutorials} />
          </SectionCard>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <DistributionCard
                title={t('support.tutorialInsights.byTopic')}
                buckets={report.by_topic.map((group) => ({ key: group.label, count: group.views }))}
                emptyText={t('support.tutorialInsights.noData')}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <DistributionCard
                title={t('support.tutorialInsights.byLanguage')}
                buckets={report.by_language.map((group) => ({ key: languageLabel(group.key), count: group.views }))}
                emptyText={t('support.tutorialInsights.noData')}
              />
            </Grid>
          </Grid>
        </>
      ) : (
        <QueryGuard loading={loading} error={error} errorText={t('support.tutorialInsights.loadFailed')} spinnerSx={{ py: 6 }}>
          {() => null}
        </QueryGuard>
      )}
    </Stack>
  );
}
