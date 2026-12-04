import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import {
  INTEGRATION_LINKS,
  PRODUCTION_USER_FIELDS,
  integrationFields,
  makeConnectionSchema,
  sandboxFields,
  type IntegrationProvider,
} from '@duncit/forms/schemas';
import RhfTextField from '../../../forms/components/RhfTextField';
import { fallbackT, type Translate } from '../../../i18n/fallback';
import { useTranslation } from '../../../i18n/useTranslation';
import CredentialField from '../CredentialField';
import IntegrationGuide from '../IntegrationGuide';
import SandboxSection from '../SandboxSection';
import type { ConnectionFormProps, ConnectionFormValues } from './connection.types';

/** The connection rules — @duncit/forms', the same the native sheet, the Partner app and the server hold. */
export const makeConnectionFormSchema = (provider: IntegrationProvider, hasSecret: boolean, hasSandboxSecret: boolean, t: Translate = fallbackT) =>
  makeConnectionSchema(t, provider, hasSecret, hasSandboxSecret);

/**
 * Add or edit a ShipRocket / Razorpay connection: the guide, a name, the
 * provider's credentials and (ShipRocket) the sandbox (React Hook Form + Zod).
 * Native twin: ConnectionForm.
 */
export default function ConnectionForm({ provider, defaultValues, hasSecret, hasSandboxSecret, busy, apiError, onSave, onCancel }: Readonly<ConnectionFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeConnectionFormSchema(provider, hasSecret, hasSandboxSecret, t), [t, provider, hasSecret, hasSandboxSecret]);
  const { control, handleSubmit } = useForm<ConnectionFormValues, unknown, ConnectionFormValues>({
    defaultValues,
    resolver: zodResolver(schema) as unknown as Resolver<ConnectionFormValues, unknown, ConnectionFormValues>,
    mode: 'onBlur',
  });
  const key = provider.toLowerCase();
  const sandboxOn = useWatch({ control, name: 'sandbox' }) && provider === 'SHIPROCKET';

  return (
    <Stack component="form" noValidate spacing={1.75} onSubmit={handleSubmit(onSave)} data-testid={`connection-form-${key}`}>
      <IntegrationGuide provider={provider} defaultExpanded={!hasSecret} />
      {apiError && <Alert severity="error" data-testid={`connection-${key}-error`}>{apiError}</Alert>}
      <RhfTextField control={control} name="label" label={t('partners.integrations.label')} hint={t('partners.integrations.labelHint')} required size="small" />
      {integrationFields(t, provider).map((field) => (
        <CredentialField
          key={field.name}
          control={control}
          field={field}
          secretOnFile={hasSecret}
          disabled={sandboxOn && PRODUCTION_USER_FIELDS.has(field.name)}
        />
      ))}
      {provider === 'SHIPROCKET' && (
        <SandboxSection control={control}>
          {sandboxFields(t, INTEGRATION_LINKS.SHIPROCKET.sandboxApi).map((field) => (
            <CredentialField key={field.name} control={control} field={field} secretOnFile={hasSandboxSecret} />
          ))}
        </SandboxSection>
      )}
      <Stack direction="row" sx={{ gap: 1.5 }}>
        <DuncitButton variant="outlined" fullWidth disabled={busy} onClick={onCancel} data-testid={`connection-${key}-cancel`}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" fullWidth loading={busy} data-testid={`connection-${key}-save`}>
          {t('partners.brandWizard.integration.connect')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
