import { Grid, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { PLATFORM_LABEL } from '../../copy';
import type { QualityReport } from '../queries';
import ScoreBar from './ScoreBar';

/** Where each quality parameter and each network stands, as bars against the target. */
export default function ReportBars({ report }: Readonly<{ report: QualityReport }>) {
  const { t, locale } = useTranslation();
  const counted = (posts: number) => t('marketing.planner.postsCounted', { count: posts });
  return (
    <>
      <Grid size={{ xs: 12, md: 7 }}>
        <SectionCard title={t('marketing.planner.byParameter')} subtitle={t('marketing.planner.byParameterHint')}>
          <Stack spacing={1.5} data-testid="planner-report-parameters">
            {report.parameters.map((parameter) => (
              <ScoreBar
                key={parameter.name}
                name={parameter.name}
                value={t('marketing.planner.parameterValue', { vars: { score: parameter.average_score.toLocaleString(locale, { maximumFractionDigits: 1 }) } })}
                percent={parameter.average_score * 10}
                minScore={report.min_score}
                note={counted(parameter.posts)}
              />
            ))}
          </Stack>
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, md: 5 }}>
        <SectionCard title={t('marketing.planner.byNetwork')} subtitle={t('marketing.planner.byNetworkHint')}>
          <Stack spacing={1.5} data-testid="planner-report-networks">
            {report.platforms.map((row) => (
              <ScoreBar
                key={row.platform}
                name={t(PLATFORM_LABEL[row.platform])}
                value={t('marketing.planner.scoreValue', { vars: { score: row.average_score } })}
                percent={row.average_score}
                minScore={report.min_score}
                note={counted(row.posts)}
              />
            ))}
          </Stack>
        </SectionCard>
      </Grid>
    </>
  );
}
