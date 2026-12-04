import { Alert, AlertTitle, Chip, Stack } from '@mui/material';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useReasonPrompt } from '../common/useReasonPrompt';
import { CLEAR_EMERGENCY, EMERGENCY_DISABLE, type ClickstreamConfig } from './queries';
import { useConfigChange } from './useConfigChange';

interface Props {
  config: Pick<ClickstreamConfig, 'killed' | 'kill_reason' | 'kill_at' | 'throttle' | 'throttle_reason'>;
  canManage: boolean;
}

/** The kill switch — stops all collection on every app at once — and the automatic throttle's state. */
export default function EmergencyCard({ config, canManage }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { ask, dialog } = useReasonPrompt();
  const kill = useConfigChange(EMERGENCY_DISABLE, 'emergencyDisableClickstream');
  const clear = useConfigChange(CLEAR_EMERGENCY, 'clearClickstreamEmergency');
  const press = () =>
    config.killed
      ? ask({ title: t('analytics.clickstream.emergency.clearTitle'), description: t('analytics.clickstream.emergency.clearBody'), confirmLabel: t('analytics.clickstream.emergency.clear'), onReason: (reason) => clear.run({ reason }) })
      : ask({ title: t('analytics.clickstream.emergency.killTitle'), description: t('analytics.clickstream.emergency.killBody'), confirmLabel: t('analytics.clickstream.emergency.kill'), onReason: (reason) => kill.run({ reason }) });
  return (
    <Alert
      severity={config.killed ? 'error' : 'warning'}
      icon={<PowerSettingsNewIcon />}
      data-testid="clickstream-emergency"
      action={
        canManage ? (
          <DuncitButton color={config.killed ? 'inherit' : 'error'} variant="contained" size="small" onClick={press} data-testid="clickstream-emergency-button">
            {t(config.killed ? 'analytics.clickstream.emergency.clear' : 'analytics.clickstream.emergency.kill')}
          </DuncitButton>
        ) : undefined
      }
    >
      <AlertTitle>{t(config.killed ? 'analytics.clickstream.emergency.killedTitle' : 'analytics.clickstream.emergency.title')}</AlertTitle>
      <Stack spacing={1}>
        <span>
          {config.killed
            ? t('analytics.clickstream.emergency.killedBody', { vars: { reason: config.kill_reason, when: config.kill_at ? formatDateTime(config.kill_at) : '' } })
            : t('analytics.clickstream.emergency.body')}
        </span>
        <Stack direction="row" spacing={1}>
          <Chip
            size="small"
            color={config.throttle === 'NONE' ? 'success' : 'warning'}
            label={t('analytics.clickstream.emergency.throttle', { vars: { level: config.throttle } })}
            data-testid="clickstream-emergency-throttle"
          />
          {config.throttle !== 'NONE' && config.throttle_reason && <Chip size="small" variant="outlined" label={config.throttle_reason} />}
        </Stack>
      </Stack>
      {dialog}
    </Alert>
  );
}
