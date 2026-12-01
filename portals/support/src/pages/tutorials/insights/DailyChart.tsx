import { useState } from 'react';
import { Box, MenuItem, TextField, Tooltip, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { TutorialInsightDay } from '@duncit/gql-types';
import { DAILY_METRICS, isDailyMetric, metricLabel, valuesOf, type DailyMetric } from './metrics';

const CHART_HEIGHT = 180;

/** One figure, day by day, as bars. The whole chart reads as one sentence to a screen reader. */
export default function DailyChart({ daily }: Readonly<{ daily: readonly TutorialInsightDay[] }>) {
  const { t } = useTranslation();
  const { formatDay } = useDateFormat();
  const [metric, setMetric] = useState<DailyMetric>('views');
  const values = valuesOf(daily, metric);
  const total = values.reduce((sum, value) => sum + value, 0);
  const max = Math.max(1, ...values);
  const label = metricLabel(t, metric);
  const first = daily[0]?.date ?? '';
  const last = daily.at(-1)?.date ?? '';

  return (
    <SectionCard
      title={t('support.tutorialInsights.dailyTitle')}
      action={
        <TextField
          select
          size="small"
          label={t('support.tutorialInsights.dailyMetric')}
          value={metric}
          onChange={(event) => {
            if (isDailyMetric(event.target.value)) setMetric(event.target.value);
          }}
          sx={{ minWidth: 160 }}
          slotProps={{ htmlInput: { 'data-testid': 'tutorial-insights-metric' } }}
        >
          {DAILY_METRICS.map((option) => (
            <MenuItem key={option} value={option}>
              {metricLabel(t, option)}
            </MenuItem>
          ))}
        </TextField>
      }
    >
      <Box
        role="img"
        aria-label={t('support.tutorialInsights.dailySummary', {
          vars: { metric: label, total, from: formatDay(first), to: formatDay(last) },
        })}
        data-testid="tutorial-insights-chart"
        sx={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: CHART_HEIGHT, borderBottom: 1, borderColor: 'divider' }}
      >
        {daily.map((day, index) => (
          <Tooltip key={day.date} title={t('support.tutorialInsights.dailyPoint', { vars: { day: formatDay(day.date), value: values[index] } })}>
            <Box sx={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end' }}>
              <Box
                sx={{
                  width: '100%',
                  height: `${(values[index] / max) * 100}%`,
                  minHeight: values[index] > 0 ? 2 : 0,
                  bgcolor: 'primary.main',
                  borderTopLeftRadius: 2,
                  borderTopRightRadius: 2,
                }}
              />
            </Box>
          </Tooltip>
        ))}
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {formatDay(first)}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {formatDay(last)}
        </Typography>
      </Box>
      {total === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          {t('support.tutorialInsights.noData')}
        </Typography>
      )}
    </SectionCard>
  );
}
