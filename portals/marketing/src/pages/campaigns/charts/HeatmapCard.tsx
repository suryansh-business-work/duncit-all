import { useMemo } from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { EmptyState, chartSeriesColor } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { MetricCard } from '../../analytics-shared/AnalyticsLayout';
import { mondayFirstWeekdays } from '../../social-accounts-page/publish/calendar-grid';
import type { CampaignHeatCell } from '../queries';
import { useCampaignNumbers } from '../rates';
import { HOURS, WEEKDAYS, heatGrid, hourText } from './heat';

/** The faintest step an hour with anything in it is drawn in, so a little still shows. */
const FLOOR = 0.12;

/** Every third hour is named: all 24 do not fit on a phone. */
const NAMED_EVERY = 3;

/** When people open and click, hour by hour of the week: one colour, deeper where there is more. A table, so it reads without the colour. */
export default function HeatmapCard({ cells }: Readonly<{ cells: readonly CampaignHeatCell[] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const numbers = useCampaignNumbers();
  const { formatClock } = useDateFormat({ timeZoneAware: true });
  const grid = useMemo(() => heatGrid(cells), [cells]);
  const days = mondayFirstWeekdays();
  const color = chartSeriesColor(theme, 0);
  const dayOf = (weekday: number) => days[WEEKDAYS.indexOf(weekday)];
  const cellText = (weekday: number, hour: number) =>
    t('marketing.campaigns.chart.heatCell', {
      vars: { day: dayOf(weekday), time: formatClock(hourText(hour)), n: numbers.count(grid.count(weekday, hour)) },
    });

  return (
    <MetricCard title={t('marketing.campaigns.chart.heatmap')} help={t('marketing.campaigns.chart.heatmapHelp')}>
      {grid.best ? (
        <>
          <Typography variant="body2" sx={{ mb: 1 }} data-testid="heatmap-best">
            {t('marketing.campaigns.chart.heatBest', { vars: { day: dayOf(grid.best.weekday), time: formatClock(hourText(grid.best.hour)) } })}
          </Typography>
          <Box sx={{ overflowX: 'auto' }}>
            <Box component="table" aria-label={t('marketing.campaigns.chart.heatmap')} sx={{ borderSpacing: '2px', width: '100%', tableLayout: 'fixed', minWidth: 560 }}>
              <thead>
                <tr>
                  <Box component="th" sx={{ width: 48 }} aria-label={t('marketing.campaigns.chart.weekday')} />
                  {HOURS.map((hour) => (
                    <Box component="th" key={hour} scope="col" abbr={formatClock(hourText(hour))} sx={{ p: 0, textAlign: 'left', whiteSpace: 'nowrap' }}>
                      {hour % NAMED_EVERY === 0 && (
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {formatClock(hourText(hour))}
                        </Typography>
                      )}
                    </Box>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((weekday) => (
                  <tr key={weekday}>
                    <Box component="th" scope="row" sx={{ p: 0, textAlign: 'left' }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {dayOf(weekday)}
                      </Typography>
                    </Box>
                    {HOURS.map((hour) => {
                      const share = grid.share(weekday, hour);
                      const text = cellText(weekday, hour);
                      return (
                        <Tooltip key={hour} title={text}>
                          <Box
                            component="td"
                            aria-label={text}
                            data-testid={`heat-${weekday}-${hour}`}
                            data-share={share.toFixed(2)}
                            sx={{ height: 20, p: 0, borderRadius: 0.5, bgcolor: share > 0 ? alpha(color, FLOOR + share * (1 - FLOOR)) : 'action.hover' }}
                          />
                        </Tooltip>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        </>
      ) : (
        <EmptyState compact title={t('marketing.campaigns.chart.nothingYet')} data-testid="campaign-heatmap-empty" />
      )}
    </MetricCard>
  );
}
