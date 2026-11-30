import { useQuery } from '@apollo/client/react';
import { Alert, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import ScienceIcon from '@mui/icons-material/Science';
import { DuncitButton } from '@duncit/buttons';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { SOCIAL_INTEL_HEALTH, type SocialIntelHealth } from './intelligence.queries';

const SUBTLE = { color: 'text.secondary' } as const;
const DAYS = 7;

/**
 * Connected account health, the permissions Business Discovery needs, and how
 * reads have gone this week: requests, success rate, cache hits, errors by
 * kind, this hour's budget and whether reads are paused after a rate limit.
 * "Test Business Discovery" reads the reading account's own profile afresh.
 */
export default function HealthPanel({ onTest, testing }: Readonly<{ onTest: (handle: string) => void; testing: boolean }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ marketingSocialIntelHealth: SocialIntelHealth }>(SOCIAL_INTEL_HEALTH, {
    variables: { days: DAYS },
    fetchPolicy: 'cache-and-network',
  });
  const health = data?.marketingSocialIntelHealth;
  if (loading && !health) return <LinearProgress />;
  if (error && !health) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!health) return null;
  const reader = health.accounts.find((account) => account.reads_profiles);
  const kpis = [
    { key: 'requests', label: t('marketing.socialIntel.kpiRequests'), value: health.requests },
    { key: 'success', label: t('marketing.socialIntel.kpiSuccess'), value: health.success_rate_pct == null ? '—' : `${health.success_rate_pct}%` },
    { key: 'cache', label: t('marketing.socialIntel.kpiCacheHits'), value: health.cache_hits },
    { key: 'budget', label: t('marketing.socialIntel.kpiBudget'), value: `${health.used_this_hour} / ${health.hourly_budget}` },
  ];
  return (
    <Stack spacing={2} data-testid="social-intel-health">
      {health.breaker_open && <Alert severity="warning">{t('marketing.socialIntel.paused', { vars: { until: formatDateTime(health.breaker_open_until ?? '') } })}</Alert>}
      {!reader && <Alert severity="error">{t('marketing.socialIntel.noReader')}</Alert>}
      <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {health.accounts.map((account) => (
          <Stack component="li" key={account.id} spacing={0.5} data-testid={`social-intel-account-${account.id}`}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{`@${account.handle || account.name} · ${account.platform}`}</Typography>
              <Chip size="small" color={account.status === 'CONNECTED' ? 'success' : 'error'} label={account.status} />
              {account.reads_profiles && <Chip size="small" color="primary" label={t('marketing.socialIntel.readsProfiles')} />}
            </Stack>
            {account.missing_permissions.length > 0 && (
              <Alert severity="warning">{t('marketing.socialIntel.missingPermissions', { vars: { list: account.missing_permissions.join(', ') } })}</Alert>
            )}
            {account.platform === 'INSTAGRAM' && !account.scopes_known && (
              <Typography variant="caption" sx={SUBTLE}>
                {t('marketing.socialIntel.scopesUnknown')}
              </Typography>
            )}
            {account.token_expires_at && (
              <Typography variant="caption" sx={SUBTLE}>
                {t('marketing.socialIntel.tokenExpires', { vars: { date: formatDateTime(account.token_expires_at) } })}
              </Typography>
            )}
          </Stack>
        ))}
      </Stack>
      <Stack direction="row" spacing={3} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {kpis.map((kpi) => (
          <Stack key={kpi.key} data-testid={`social-intel-kpi-${kpi.key}`}>
            <Typography variant="caption" sx={SUBTLE}>
              {kpi.label}
            </Typography>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {kpi.value}
            </Typography>
          </Stack>
        ))}
      </Stack>
      {health.errors.length > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} data-testid="social-intel-errors">
          {health.errors.map((row) => (
            <Chip key={row.code} size="small" variant="outlined" label={`${row.code}: ${row.count}`} />
          ))}
        </Stack>
      )}
      {reader?.handle && (
        <Stack direction="row">
          <DuncitButton variant="outlined" startIcon={<ScienceIcon />} loading={testing} onClick={() => onTest(reader.handle)} data-testid="social-intel-test">
            {t('marketing.socialIntel.testDiscovery')}
          </DuncitButton>
        </Stack>
      )}
    </Stack>
  );
}
