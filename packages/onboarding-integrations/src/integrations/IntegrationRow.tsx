import { Card, CardContent, Chip, Stack, Switch, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat } from '@duncit/app-settings';
import { createLogger, fireAndForget } from '@duncit/logs';

import { useTranslation } from '../i18n';
import { kindLabel, scopeLabel } from '../labels';
import type { Integration } from '../types';

const logger = createLogger('portal');

interface Props {
  integration: Integration;
  onToggle: (integration: Integration, enabled: boolean) => Promise<void>;
  onRotate: (integration: Integration) => Promise<void>;
  onRevoke: (integration: Integration) => Promise<void>;
}

/** One channel or partner client: on/off, scopes, rate limit, key prefix and last activity. */
export default function IntegrationRow({ integration, onToggle, onRotate, onRevoke }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const ns = 'onboardingIntegrations.integrations';
  const isClient = integration.kind === 'API_CLIENT';
  const when = (iso: string | null) => (iso ? formatDateTime(iso) : t('onboardingIntegrations.never'));

  return (
    <Card variant="outlined" data-testid={`integration-${integration.key}`}>
      <CardContent>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
          <Stack spacing={1} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                {integration.name}
              </Typography>
              <Chip size="small" variant="outlined" label={kindLabel(t, integration.kind)} />
            </Stack>
            {isClient && (
              <>
                <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {integration.scopes.map((scope) => (
                    <Chip key={scope} size="small" label={scopeLabel(t, scope)} />
                  ))}
                </Stack>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(`${ns}.rateLimit`, { vars: { count: integration.rate_limit_per_minute } })} ·{' '}
                  {integration.key_prefix ? t(`${ns}.keyPrefix`, { vars: { prefix: integration.key_prefix } }) : t(`${ns}.noKey`)}
                </Typography>
              </>
            )}
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t(`${ns}.lastSuccess`, { vars: { when: when(integration.last_success_at) } })} ·{' '}
              {t(`${ns}.lastFailure`, { vars: { when: when(integration.last_failure_at) } })}
            </Typography>
            {integration.last_error && (
              <Typography variant="caption" sx={{ color: 'error.main' }}>
                {integration.last_error}
              </Typography>
            )}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
            {isClient && (
              <>
                <DuncitButton size="small" onClick={() => onRotate(integration)} data-testid={`rotate-${integration.key}`}>
                  {t(`${ns}.rotate`)}
                </DuncitButton>
                <DuncitButton size="small" color="error" onClick={() => onRevoke(integration)} data-testid={`revoke-${integration.key}`}>
                  {t(`${ns}.revoke`)}
                </DuncitButton>
              </>
            )}
            <Switch
              checked={integration.enabled}
              onChange={(event) => fireAndForget(onToggle(integration, event.target.checked), logger, 'onboarding-integrations', 'toggleIntegration')}
              slotProps={{ input: { 'aria-label': t(`${ns}.enableAria`, { vars: { name: integration.name } }), 'data-testid': `toggle-${integration.key}` } as Record<string, string> }}
            />
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
