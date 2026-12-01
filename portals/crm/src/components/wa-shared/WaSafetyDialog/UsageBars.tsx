import { useId } from 'react';
import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { waPercent } from '@duncit/utils';
import type { WaSafetyView } from '../waOps.gql';

const FULL = 100;
const NEARLY_FULL = 80;

function barColor(pct: number): 'success' | 'warning' | 'error' {
  if (pct >= FULL) return 'error';
  return pct >= NEARLY_FULL ? 'warning' : 'success';
}

function UsageBar({ label, used, limit }: Readonly<{ label: string; used: number; limit: number }>) {
  const { t } = useTranslation();
  const id = useId();
  const pct = Math.min(FULL, waPercent(used, limit));
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
        <Typography id={id} variant="body2">
          {label}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {t('crmWaGen.safety.usedOf', { vars: { used, limit } })}
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={pct} color={barColor(pct)} aria-labelledby={id} sx={{ borderRadius: 1 }} />
    </Box>
  );
}

/** How much of today's limits is used, and when the next bulk message goes out. */
export default function UsageBars({ safety }: Readonly<{ safety: WaSafetyView }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} data-testid="wa-usage">
      <UsageBar label={t('crmWaGen.safety.today')} used={safety.sent_today} limit={safety.daily_limit} />
      <UsageBar label={t('crmWaGen.safety.hour')} used={safety.sent_last_hour} limit={safety.hourly_limit} />
      <UsageBar label={t('crmWaGen.safety.newPeople')} used={safety.new_contacts_today} limit={safety.new_contacts_daily_limit} />
      {safety.consecutive_failures > 0 ? (
        <Typography variant="body2" color="error">
          {t('crmWaGen.safety.failures', { count: safety.consecutive_failures })}
        </Typography>
      ) : null}
      {safety.next_send_at ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crmWaGen.safety.nextSend', { vars: { date: formatDateTime(safety.next_send_at) } })}
        </Typography>
      ) : null}
    </Stack>
  );
}
