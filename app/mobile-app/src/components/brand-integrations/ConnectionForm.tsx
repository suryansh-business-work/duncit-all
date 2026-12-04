import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import {
  INTEGRATION_LINKS,
  PRODUCTION_USER_FIELDS,
  integrationFields,
  makeConnectionSchema,
  sandboxFields,
  type ConnectionFormValues,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { CredentialField } from './CredentialField';
import { IntegrationGuide } from './IntegrationGuide';
import { SandboxSection } from './SandboxSection';

interface Props {
  provider: IntegrationProvider;
  defaultValues: ConnectionFormValues;
  /** A secret is already on file, so its field may be left blank. */
  hasSecret: boolean;
  /** ShipRocket: a sandbox password is already on file, so its field may be left blank. */
  hasSandboxSecret: boolean;
  busy: boolean;
  /** The server's refusal of the last save. */
  apiError: string | null;
  onSave: (values: ConnectionFormValues) => void;
  onCancel: () => void;
}

/**
 * Add or edit one saved Razorpay / ShipRocket connection with the shared Zod
 * rules. Saving checks it against the vendor. RN twin of the Partner app's
 * ConnectionForm.
 */
export function ConnectionForm({
  provider,
  defaultValues,
  hasSecret,
  hasSandboxSecret,
  busy,
  apiError,
  onSave,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () => makeConnectionSchema(t, provider, hasSecret, hasSandboxSecret),
    [t, provider, hasSecret, hasSandboxSecret],
  );
  const { control, handleSubmit } = useForm<ConnectionFormValues, unknown, ConnectionFormValues>({
    defaultValues,
    resolver: formResolver<ConnectionFormValues>(schema),
    mode: 'onBlur',
  });
  const key = provider.toLowerCase();
  const sandboxOn = useWatch({ control, name: 'sandbox' }) && provider === 'SHIPROCKET';

  return (
    <YStack gap={14} testID={`connection-form-${key}`}>
      <IntegrationGuide provider={provider} defaultExpanded={!hasSecret} />
      {apiError ? (
        <Text role="alert" fontSize={13} color="$danger" testID={`connection-${key}-error`}>
          {apiError}
        </Text>
      ) : null}
      <FormTextField
        control={control}
        name="label"
        label={t('partners.integrations.label')}
        hint={t('partners.integrations.labelHint')}
        required
      />
      {integrationFields(t, provider).map((field) => (
        <CredentialField
          key={field.name}
          control={control}
          field={field}
          secretOnFile={hasSecret}
          disabled={sandboxOn && PRODUCTION_USER_FIELDS.has(field.name)}
        />
      ))}
      {provider === 'SHIPROCKET' ? (
        <SandboxSection control={control}>
          {sandboxFields(t, INTEGRATION_LINKS.SHIPROCKET.sandboxApi).map((field) => (
            <CredentialField
              key={field.name}
              control={control}
              field={field}
              secretOnFile={hasSandboxSecret}
            />
          ))}
        </SandboxSection>
      ) : null}
      <XStack gap={12}>
        <YStack flex={1}>
          <DuncitButton
            label={t('shell.common.cancel')}
            variant="outline"
            fullWidth
            disabled={busy}
            testID={`connection-${key}-cancel`}
            onPress={onCancel}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            label={t('partners.brandWizard.integration.connect')}
            fullWidth
            loading={busy}
            testID={`connection-${key}-save`}
            onPress={handleSubmit(onSave)}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
