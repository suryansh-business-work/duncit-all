import { useState } from 'react';
import { useLazyQuery, useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';

import { useTranslation } from '../i18n';
import { checkLabel, checkStatusLabel, kindLabel, statusTone, type Tone } from '../labels';
import { ONBOARDING_INTEGRATION_HEALTH, RUN_ONBOARDING_SAFE_TESTS, VALIDATE_ONBOARDING_INTEGRATION } from '../queries';
import type { ApiTestResult, HealthRow, IntegrationCheck, IntegrationHealth } from '../types';
import CheckResults from './CheckResults';

/** A channel is off, healthy, or needs attention — in that order of precedence. */
export function channelState(row: Pick<HealthRow, 'enabled' | 'healthy'>): { status: 'off' | 'healthy' | 'unhealthy'; tone: Tone } {
  if (!row.enabled) return { status: 'off', tone: 'default' };
  return row.healthy ? { status: 'healthy', tone: 'success' } : { status: 'unhealthy', tone: 'error' };
}

/**
 * Channel health, the delivery backlog, a full validation (slots, surveys,
 * OpenWA number, bot, hooks) and the read-only API smoke tests.
 */
export default function HealthPanel() {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.health';
  const { data, loading, error } = useQuery<{ onboardingIntegrationHealth: IntegrationHealth }>(ONBOARDING_INTEGRATION_HEALTH, { fetchPolicy: 'network-only' });
  const [validate, validation] = useLazyQuery<{ validateOnboardingIntegration: IntegrationCheck[] }>(VALIDATE_ONBOARDING_INTEGRATION, { fetchPolicy: 'network-only' });
  const [runSafe] = useMutation<{ runOnboardingSafeTests: ApiTestResult[] }>(RUN_ONBOARDING_SAFE_TESTS);
  const [safe, setSafe] = useState<ApiTestResult[] | null>(null);
  const health = data?.onboardingIntegrationHealth;
  const checks = validation.data?.validateOnboardingIntegration ?? [];

  const onSafe = async () => {
    try {
      const result = await runSafe();
      setSafe(result.data?.runOnboardingSafeTests ?? []);
    } catch (caught) {
      notifyError(caught instanceof Error && caught.message ? caught.message : t('onboardingIntegrations.saveFailed'));
    }
  };

  const healthRows = (health?.integrations ?? []).map((row) => {
    const { status, tone } = channelState(row);
    return { key: row.key, tone, statusText: t(`${ns}.${status}`), title: row.name, detail: kindLabel(t, row.kind) };
  });

  return (
    <QueryGuard loading={loading && !health} error={error}>
      {health && (
        <Stack spacing={2}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                {t(`${ns}.title`)}
              </Typography>
              <CheckResults rows={healthRows} label={t(`${ns}.title`)} testId="health-rows" />
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t(`${ns}.backlog`, { vars: { pending: health.deliveries_pending, failed: health.deliveries_failed, dead: health.deliveries_dead } })}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {health.openwa_connected_accounts.length > 0 ? t(`${ns}.connected`, { vars: { numbers: health.openwa_connected_accounts.join(', ') } }) : t(`${ns}.noneConnected`)}
              </Typography>
            </CardContent>
          </Card>
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={1}>
                <DuncitButton variant="contained" onClick={() => validate()} loading={validation.loading} sx={{ alignSelf: 'flex-start' }} data-testid="run-validation">
                  {t(validation.loading ? `${ns}.validating` : `${ns}.validate`)}
                </DuncitButton>
                {validation.error && <Alert severity="error">{validation.error.message}</Alert>}
                {checks.length === 0 && !validation.loading && !validation.error && <Typography sx={{ color: 'text.secondary' }}>{t(`${ns}.validationEmpty`)}</Typography>}
                <CheckResults
                  rows={checks.map((check) => ({ key: check.key, tone: statusTone(check.status), statusText: checkStatusLabel(t, check.status), title: `${checkLabel(t, check.key)} · ${check.message}`, detail: check.detail }))}
                  label={t(`${ns}.validate`)}
                  testId="validation-rows"
                />
              </Stack>
            </CardContent>
          </Card>
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={1}>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(`${ns}.safeTestsHint`)}
                </Typography>
                <DuncitButton variant="outlined" onClick={onSafe} sx={{ alignSelf: 'flex-start' }} data-testid="run-safe-tests">
                  {t(`${ns}.safeTests`)}
                </DuncitButton>
                {safe && (
                  <CheckResults
                    rows={safe.map((row) => ({
                      key: row.endpoint_id,
                      tone: row.ok ? 'success' : 'error',
                      statusText: checkStatusLabel(t, row.ok ? 'PASS' : 'FAIL'),
                      title: `${row.endpoint_id} · ${t(row.ok ? 'onboardingIntegrations.api.ok' : 'onboardingIntegrations.api.failed', { vars: { ms: row.duration_ms } })}`,
                      detail: row.error,
                    }))}
                    label={t(`${ns}.safeTests`)}
                    testId="safe-test-rows"
                  />
                )}
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      )}
    </QueryGuard>
  );
}
