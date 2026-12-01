import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Grid, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialPlatform } from '../../queries';
import { platformVariables } from '../../publish.queries';
import type { Planner } from '../planner';
import { SOCIAL_QUALITY_REPORT, type QualityReport as Report } from '../queries';
import { PERIOD_LABEL, REPORT_PERIODS, reportRange, type ReportPeriod } from './report-period';
import ReportBars from './ReportBars';
import ReportPosts from './ReportPosts';
import ReportTiles from './ReportTiles';

interface Props {
  planner: Planner;
  /** A check is running: another waits for it. */
  checking: boolean;
  /** Only posts to this network; null or absent for every network. */
  platform?: SocialPlatform | null;
}

/**
 * How good the calendar's posts are over a period: the average, where each
 * quality parameter and network stands, and which posts to look at first, all
 * from the checks already made. One button checks the posts that are missing.
 */
export default function QualityReport({ planner, checking, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const { dayKey, now } = useDateFormat({ timeZoneAware: true });
  const [period, setPeriod] = useState<ReportPeriod>('BOTH');
  const { data, loading, error } = useQuery<{ socialQualityReport: Report }>(SOCIAL_QUALITY_REPORT, {
    variables: { ...reportRange(period, dayKey(now())), ...platformVariables(platform) },
    fetchPolicy: 'cache-and-network',
  });
  const report = data?.socialQualityReport;

  return (
    <Stack spacing={2} data-testid="planner-quality-report">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <TextField
          select
          size="small"
          label={t('marketing.planner.period')}
          value={period}
          onChange={(event) => setPeriod(event.target.value as ReportPeriod)}
          sx={{ minWidth: 220 }}
        >
          {REPORT_PERIODS.map((option) => (
            <MenuItem key={option} value={option}>
              {t(PERIOD_LABEL[option])}
            </MenuItem>
          ))}
        </TextField>
        {report && report.to_check.length > 0 && (
          <DuncitButton
            variant="contained"
            startIcon={<AutoAwesomeIcon />}
            disabled={checking}
            onClick={() => planner.checkQuality(report.to_check)}
            data-testid="planner-check-rest"
          >
            {t('marketing.planner.checkRest', { count: report.to_check.length })}
          </DuncitButton>
        )}
      </Stack>
      {loading && !report && <LinearProgress />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {report && <ReportTiles report={report} />}
      {report?.checked === 0 && <EmptyState compact title={t('marketing.planner.nothingChecked')} data-testid="planner-nothing-checked" />}
      {report && report.checked > 0 && (
        <Grid container spacing={2}>
          <ReportBars report={report} />
          <ReportPosts title={t('marketing.planner.weakest')} empty={t('marketing.planner.noneWeak')} posts={report.weakest} planner={planner} />
          <ReportPosts title={t('marketing.planner.best')} empty={t('marketing.planner.noneBest')} posts={report.best} planner={planner} />
        </Grid>
      )}
    </Stack>
  );
}
