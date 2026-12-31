import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { STUDIO_EARNINGS_COPY, compactAmount, formatMoney, type ReportPeriodChoice, type StudioHomeId } from '@duncit/utils';
import { PeriodPicker, type InsightWindow } from '@duncit/venue-smart/insights';
import DateField from '../../components/DateField';
import { useStudioCopy } from '../useStudioCopy';
import DashboardCard from './DashboardCard';
import TrendBars from './TrendBars';
import type { EarningsState } from './useStudioEarnings';

const quietSx = { fontSize: 14, color: 'text.secondary' } as const;

/** The figure and its chart, or what stands in for them while loading, on failure or when the period is empty. */
function EarningsBody({ state }: Readonly<{ state: EarningsState }>) {
  const { t } = useStudioCopy();
  const { earnings, failed, retry } = state;
  if (failed) {
    return (
      <Stack spacing={1.5} role="alert" data-testid="earnings-failed" sx={{ alignItems: 'flex-start' }}>
        <Typography sx={quietSx}>{t('studioApp.dashboard.earnings.failed')}</Typography>
        <DuncitButton data-testid="earnings-retry" variant="outlined" onClick={retry}>
          {t('studioApp.dashboard.earnings.retry')}
        </DuncitButton>
      </Stack>
    );
  }
  if (!earnings) {
    return (
      <Typography data-testid="earnings-loading" sx={quietSx}>
        {t('studioApp.dashboard.earnings.loading')}
      </Typography>
    );
  }
  return (
    <Stack spacing={1.5}>
      <Typography data-testid="earnings-total" component="p" sx={{ fontSize: 34, fontWeight: 800, lineHeight: '40px' }}>
        {formatMoney(earnings.total, { symbol: earnings.currency, compact: true })}
      </Typography>
      {earnings.total > 0 ? (
        <TrendBars
          testId="earnings"
          bars={earnings.bars.map((bar) => ({ start: bar.start, unit: bar.unit, value: bar.earning }))}
          format={(value) => `${earnings.currency}${compactAmount(value)}`}
        />
      ) : (
        <Typography data-testid="earnings-empty" sx={quietSx}>
          {t('studioApp.dashboard.earnings.empty')}
        </Typography>
      )}
    </Stack>
  );
}

interface Props {
  id: StudioHomeId;
  choice: ReportPeriodChoice;
  window: InsightWindow;
  onPeriodChange: (next: ReportPeriodChoice) => void;
  state: EarningsState;
}

/** The top of every studio's dashboard: what the partner earned over the period they pick, and how it moved. Native twin: EarningsCard. */
export default function EarningsCard({ id, choice, window, onPeriodChange, state }: Readonly<Props>) {
  const { t } = useStudioCopy();
  const copy = STUDIO_EARNINGS_COPY[id];
  return (
    <DashboardCard testId="studio-earnings" title={t('studioApp.dashboard.earnings.title')} info={t(copy.info)}>
      <PeriodPicker choice={choice} window={window} DateField={DateField} onChange={onPeriodChange} />
      <EarningsBody state={state} />
      <Typography data-testid="earnings-caption" sx={{ fontSize: 12, color: 'text.secondary' }}>
        {t(copy.caption)}
      </Typography>
    </DashboardCard>
  );
}
