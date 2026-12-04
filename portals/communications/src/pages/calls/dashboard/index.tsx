import { useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import VobizCreditCard from '../VobizCreditCard';
import { CRM_CALL_STATS } from '../queries';
import AiLatencyCard from './AiLatencyCard';
import ProviderStatsCard from './ProviderStatsCard';

/** The periods the board can show, in days. */
export const CALL_RANGES = [
  { days: 7, labelKey: 'tech.calls.range7' },
  { days: 30, labelKey: 'tech.calls.range30' },
  { days: 90, labelKey: 'tech.calls.range90' },
] as const;

/**
 * Calls › Dashboard: every carrier's calls, answers, talk time and cost over a
 * period, the Vobiz credit left to spend, and how fast the AI agent answers.
 */
export default function CallsDashboardPage() {
  const { t } = useTranslation();
  const [days, setDays] = useState<number>(30);
  const { data, error } = useQuery(CRM_CALL_STATS, { variables: { days }, fetchPolicy: 'cache-and-network' });
  const stats = data?.crmCallStats;

  let body: ReactNode = <LinearProgress aria-label={t('tech.calls.dashboardTitle')} />;
  if (stats) {
    body = (
      <>
        {stats.providers.length > 0 ? (
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {stats.providers.map((provider) => (
              <ProviderStatsCard key={provider.provider} stats={provider} />
            ))}
          </Stack>
        ) : (
          <Alert severity="info">{t('tech.calls.noCalls')}</Alert>
        )}
        <AiLatencyCard latency={stats.ai_latency} />
      </>
    );
  } else if (error) {
    body = <Alert severity="error">{parseApiError(error)}</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('tech.calls.dashboardTitle')}
        subtitle={t('tech.calls.dashboardSubtitle')}
        actions={
          <TextField
            select
            size="small"
            label={t('tech.calls.range')}
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            sx={{ minWidth: 160 }}
          >
            {CALL_RANGES.map((range) => (
              <MenuItem key={range.days} value={range.days}>
                {t(range.labelKey)}
              </MenuItem>
            ))}
          </TextField>
        }
      />
      {body}
      <VobizCreditCard />
    </Stack>
  );
}
