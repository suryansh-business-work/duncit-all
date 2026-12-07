import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { useTranslation } from '../i18n';
import { eventLabel } from '../labels';
import type { CallbackHook } from '../types';

interface Props {
  hook: CallbackHook;
  onEdit: (hook: CallbackHook) => void;
  onTest: (hook: CallbackHook) => Promise<void>;
  onDelete: (hook: CallbackHook) => Promise<void>;
}

/** One callback hook: where it posts, which events, the secret's last four, and its actions. */
export default function HookCard({ hook, onEdit, onTest, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.hooks';
  return (
    <Card variant="outlined" data-testid={`hook-${hook.id}`}>
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
              {hook.name}
            </Typography>
            <Chip size="small" color={hook.enabled ? 'success' : 'default'} label={t(hook.enabled ? 'onboardingIntegrations.health.healthy' : 'onboardingIntegrations.health.off')} />
          </Stack>
          <Typography variant="body2" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
            {hook.url}
          </Typography>
          <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {hook.events.map((event) => (
              <Chip key={event} size="small" variant="outlined" label={eventLabel(t, event)} />
            ))}
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(`${ns}.secret`, { vars: { hint: hook.secret_hint } })}
          </Typography>
          <Stack direction="row" spacing={1}>
            <DuncitButton size="small" onClick={() => onTest(hook)} data-testid={`hook-test-${hook.id}`}>
              {t(`${ns}.test`)}
            </DuncitButton>
            <DuncitButton size="small" onClick={() => onEdit(hook)} data-testid={`hook-edit-${hook.id}`}>
              {t(`${ns}.edit`)}
            </DuncitButton>
            <DuncitButton size="small" color="error" onClick={() => onDelete(hook)} data-testid={`hook-delete-${hook.id}`}>
              {t(`${ns}.delete`)}
            </DuncitButton>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
