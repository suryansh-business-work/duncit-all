import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation, type Translate } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { clock } from '../copy';
import type { VideoInsights, VideoJob, VideoProject } from '../queries';

/** What is shown where there is nothing to measure: never a zero that was not counted. */
const NONE = '—';
const QUARTERS = [25, 50, 75, 100] as const;

const percent = (value: number | null): string => (value === null ? NONE : `${value}%`);

interface Figure {
  key: string;
  label: string;
  value: string;
  hint?: string;
}

const figuresOf = (insights: VideoInsights, t: Translate): Figure[] => [
  { key: 'views', label: t('marketing.videoGen.insights.views'), value: insights.views.toLocaleString(), hint: t('marketing.videoGen.insights.viewsHint') },
  { key: 'known', label: t('marketing.videoGen.insights.known'), value: insights.known_viewers.toLocaleString(), hint: t('marketing.videoGen.insights.knownHint') },
  { key: 'links', label: t('marketing.videoGen.insights.linkClicks'), value: insights.link_clicks.toLocaleString(), hint: t('marketing.videoGen.insights.linkClicksHint') },
  { key: 'cta', label: t('marketing.videoGen.insights.ctaClicks'), value: insights.cta_clicks.toLocaleString() },
  { key: 'watch', label: t('marketing.videoGen.insights.watch'), value: insights.average_watch_ms === null ? NONE : clock(insights.average_watch_ms) },
  { key: 'engagement', label: t('marketing.videoGen.insights.engagement'), value: percent(insights.engagement_rate), hint: t('marketing.videoGen.insights.engagementHint') },
  { key: 'completion', label: t('marketing.videoGen.insights.completion'), value: percent(insights.completion_rate) },
];

function Grid({ figures }: Readonly<{ figures: Figure[] }>) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 1.5 }}>
      {figures.map((figure) => (
        <Box key={figure.key} data-testid={`video-figure-${figure.key}`}>
          <StatCard label={figure.label} value={figure.value} hint={figure.hint} />
        </Box>
      ))}
    </Box>
  );
}

function Retention({ retention }: Readonly<{ retention: readonly number[] }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.75}>
      <Typography variant="subtitle2" component="h4">
        {t('marketing.videoGen.insights.retention')}
      </Typography>
      {retention.map((share, index) => {
        const label = t('marketing.videoGen.insights.retentionAt', { vars: { percent: QUARTERS[index], share } });
        return (
          <Stack key={QUARTERS[index]} spacing={0.25}>
            <Typography variant="caption">{label}</Typography>
            <LinearProgress variant="determinate" value={share} aria-label={label} />
          </Stack>
        );
      })}
    </Stack>
  );
}

/** How the video was made: the model and card of its clips, and the time they took together. */
function madeOf(project: VideoProject, jobs: readonly VideoJob[], t: Translate): Figure[] {
  const done = jobs.filter((job) => job.status === 'READY');
  const names = (pick: (job: VideoJob) => string) => [...new Set(done.map(pick).filter(Boolean))].join(', ') || NONE;
  return [
    { key: 'model', label: t('marketing.videoGen.insights.model'), value: names((job) => job.profile_label) },
    { key: 'gpu', label: t('marketing.videoGen.insights.gpu'), value: names((job) => job.gpu_name) },
    { key: 'render', label: t('marketing.videoGen.insights.renderTime'), value: done.length > 0 ? clock(done.reduce((sum, job) => sum + job.render_ms, 0)) : NONE },
    { key: 'score', label: t('marketing.videoGen.insights.score'), value: project.score ? String(project.score.total) : NONE },
  ];
}

export function GenerationStats({ project, jobs }: Readonly<{ project: VideoProject; jobs: readonly VideoJob[] }>) {
  const { t } = useTranslation();
  return <Grid figures={madeOf(project, jobs, t)} />;
}

/** How one shared version is watched. */
export default function InsightsPanel({ insights }: Readonly<{ insights: VideoInsights }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle1" component="h3">
        {t('marketing.videoGen.insights.title')}
      </Typography>
      <Grid figures={figuresOf(insights, t)} />
      {insights.views === 0 ? <Typography variant="body2">{t('marketing.videoGen.insights.noViews')}</Typography> : <Retention retention={insights.retention} />}
    </Stack>
  );
}
