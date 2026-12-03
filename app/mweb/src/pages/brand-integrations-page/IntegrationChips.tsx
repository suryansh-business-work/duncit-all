import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { IntegrationStatus } from './queries';

/** Connected or not, Razorpay live / test, sandbox, and when it was last checked. Native twin: IntegrationChips. */
export function IntegrationChips({ status }: Readonly<{ status: IntegrationStatus }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (!status.configured) {
    return <ToneChip label={t('partners.brandWizard.integration.notConfigured')} tone="neutral" testId="integration-chip-state" />;
  }
  return (
    <Stack spacing={0.5}>
      <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
        <ToneChip
          label={t(status.connected ? 'partners.brandWizard.integration.connected' : 'partners.brandWizard.integration.notConnected')}
          tone={status.connected ? 'done' : 'failed'}
          testId="integration-chip-state"
        />
        {status.provider === 'RAZORPAY' && (
          <ToneChip
            label={t(status.live_mode ? 'partners.brandWizard.integration.liveMode' : 'partners.brandWizard.integration.testMode')}
            tone={status.live_mode ? 'pending' : 'neutral'}
            testId="integration-chip-mode"
          />
        )}
        {status.sandbox && <ToneChip label={t('partners.brandWizard.integration.sandboxChip')} tone="pending" testId="integration-chip-sandbox" />}
      </Stack>
      {status.checked_at && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('partners.brandWizard.integration.checkedAt', { vars: { when: formatDateTime(status.checked_at) } })}
        </Typography>
      )}
    </Stack>
  );
}

/** What the provider answered when the check failed, line by line. Native twin: IntegrationResult. */
export function IntegrationResult({ status }: Readonly<{ status: Pick<IntegrationStatus, 'message' | 'details'> }>) {
  return (
    <Alert severity="error" data-testid="integration-result">
      {status.message}
      {status.details.map((line) => (
        <Typography key={line} variant="caption" component="p" sx={{ color: 'text.secondary' }}>{line}</Typography>
      ))}
    </Alert>
  );
}
