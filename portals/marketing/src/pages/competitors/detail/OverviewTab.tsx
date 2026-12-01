import { Alert, Stack, Typography } from '@mui/material';
import { formatDay, useDateFormat, useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import LineTrendChart from '../../social-accounts-page/analytics/LineTrendChart';
import { CardGrid } from '../../analytics-shared/AnalyticsLayout';
import { Bullets, Line } from '../bits';
import type { Competitor, Detail } from '../types';
import ScoresCard from './ScoresCard';

/** What the AI wrote about it, and when; or why it could not. */
function ContextCard({ competitor }: Readonly<{ competitor: Competitor }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { context } = competitor;
  return (
    <SectionCard title={t('marketing.competitors.detail.contextTitle')} subtitle={context?.updated_at ? t('marketing.competitors.detail.contextAt', { vars: { time: formatDateTime(context.updated_at) } }) : undefined}>
      <Stack spacing={1.5} data-testid="competitor-context">
        {competitor.context_error && <Alert severity="warning">{t('marketing.competitors.detail.contextError', { vars: { reason: competitor.context_error } })}</Alert>}
        {context ? (
          <>
            <Typography variant="body1">{context.summary}</Typography>
            <Line title={t('marketing.competitors.detail.positioning')} text={context.positioning} />
            <Line title={t('marketing.competitors.detail.audience')} text={context.audience} />
            <Line title={t('marketing.competitors.detail.pricing')} text={context.pricing} />
            <Line title={t('marketing.competitors.detail.tone')} text={context.tone} />
            <Bullets title={t('marketing.competitors.detail.offers')} items={context.offers} />
            <Bullets title={t('marketing.competitors.detail.themes')} items={context.content_themes} />
            <Bullets title={t('marketing.competitors.detail.moves')} items={context.recent_moves} />
            <Bullets title={t('marketing.competitors.strengths')} items={context.strengths} />
            <Bullets title={t('marketing.competitors.weaknesses')} items={context.weaknesses} />
          </>
        ) : (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.competitors.detail.contextEmpty')}
          </Typography>
        )}
      </Stack>
    </SectionCard>
  );
}

/** Its score in each business, what it does, and how its audience moved. */
export default function OverviewTab({ detail }: Readonly<{ detail: Detail }>) {
  const { t } = useTranslation();
  const { competitor, audience_trend: trend } = detail;
  const trendTitle = t('marketing.competitors.detail.audienceTitle');
  const hasTrend = trend.followers.some((value) => value !== null);
  return (
    <Stack spacing={2}>
      {detail.scores.map((score) => (
        <ScoresCard key={score.business_id} score={score} />
      ))}
      <CardGrid>
        <ContextCard competitor={competitor} />
        <Stack spacing={2}>
          <SectionCard title={trendTitle}>
            {hasTrend ? (
              <LineTrendChart labels={trend.days.map((day) => formatDay(day))} series={[{ label: t('marketing.competitors.metric.followers'), values: trend.followers }]} ariaLabel={trendTitle} testId="competitor-audience" />
            ) : (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('marketing.competitors.dashboard.nothingYet')}
              </Typography>
            )}
          </SectionCard>
          <SectionCard title={t('marketing.competitors.detail.ourNotes')}>
            <Stack spacing={1}>
              <Line title={t('marketing.competitors.form.description')} text={competitor.description} />
              <Line title={t('marketing.competitors.form.notes')} text={competitor.notes} />
              {!competitor.description && !competitor.notes && (
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t('marketing.competitors.detail.noNotes')}
                </Typography>
              )}
            </Stack>
          </SectionCard>
        </Stack>
      </CardGrid>
    </Stack>
  );
}
