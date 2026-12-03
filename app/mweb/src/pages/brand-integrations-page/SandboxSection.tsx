import type { ReactNode } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Alert, FormControlLabel, Link, Stack, Switch, Typography } from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { INTEGRATION_LINKS, type ConnectionFormValues } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';

/** ShipRocket sandbox: the switch, where to find the sandbox user, and its own credentials. Native twin: SandboxSection. */
export default function SandboxSection({ control, children }: Readonly<{ control: Control<ConnectionFormValues>; children: ReactNode }>) {
  const { t } = useTranslation();
  const open = t('partners.brandWizard.integration.sandboxOpen');
  return (
    <Controller
      control={control}
      name="sandbox"
      render={({ field }) => (
        <Stack spacing={1.25}>
          <FormControlLabel
            control={
              <Switch
                checked={field.value}
                onChange={(e) => field.onChange(e.target.checked)}
                slotProps={{ input: { 'aria-describedby': 'integration-sandbox-hint' } }}
                data-testid="integration-shiprocket-sandbox"
              />
            }
            label={t('partners.brandWizard.integration.sandboxLabel')}
            labelPlacement="start"
            sx={{ justifyContent: 'space-between', ml: 0 }}
          />
          <Typography id="integration-sandbox-hint" variant="caption" sx={{ color: 'text.secondary' }}>
            {t('partners.brandWizard.integration.sandboxHint')}
          </Typography>
          <Link
            href={INTEGRATION_LINKS.SHIPROCKET.sandbox}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${open} (${t('partners.brandWizard.integration.opensInNewTab')})`}
            variant="body2"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
            data-testid="integration-shiprocket-sandbox-open"
          >
            {open}
            <OpenInNewRoundedIcon fontSize="inherit" />
          </Link>
          {field.value && (
            <Stack spacing={1.5} data-testid="integration-shiprocket-sandbox-section">
              <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>{t('partners.brandWizard.integration.sandboxSection')}</Typography>
              <Typography variant="body2" data-testid="integration-shiprocket-sandbox-info">{t('partners.brandWizard.integration.sandboxInfo')}</Typography>
              {children}
              <Alert severity="warning" data-testid="integration-shiprocket-sandbox-warning">
                {t('partners.brandWizard.integration.sandboxOnWarning')}
              </Alert>
            </Stack>
          )}
        </Stack>
      )}
    />
  );
}
