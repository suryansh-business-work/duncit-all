import { useEffect } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import type { VariablesOf } from '@graphql-typed-document-node/core';
import { Text, YStack } from 'tamagui';
import { crmProviderToSelect } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { CrmAppComposeProvidersDocument } from '@/graphql/leadTabs';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  /** What it sends: emails (SMTP) or calls (TWILIO_CALL). */
  type: VariablesOf<typeof CrmAppComposeProvidersDocument>['type'];
  /** Prefix for the testIDs. */
  testID: string;
}

/**
 * Which comms provider sends it — the portal's CommsProviderSelect: only the
 * active providers from the Tech portal, the default picked when nothing (or
 * a provider that is no longer active) is picked.
 */
export function ProviderField<T extends FieldValues>({
  control,
  name,
  type,
  testID,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const query = useGqlQuery(
    CrmAppComposeProvidersDocument,
    { type },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const { field } = useController({ control, name });
  const options = query.data?.commsProviderOptions;
  const { onChange } = field;
  const value = String(field.value ?? '');

  useEffect(() => {
    const next = crmProviderToSelect(options ?? [], value);
    if (next) onChange(next);
  }, [options, value, onChange]);

  return (
    <YStack gap="$1">
      <ChoiceField
        control={control}
        name={name}
        label={t('crm.components.provider')}
        options={(options ?? []).map((option) => ({
          value: option.id,
          label: option.is_default
            ? t('crm.compose.providerDefault', { vars: { name: option.name } })
            : option.name,
        }))}
        testID={`${testID}-provider`}
      />
      {query.error ? (
        <Text color="$danger" fontSize="$2" role="alert">
          {query.error}
        </Text>
      ) : null}
      {options && options.length === 0 ? (
        <Text color="$muted" fontSize="$2" testID={`${testID}-no-providers`}>
          {t('crm.compose.noProviders')}
        </Text>
      ) : null}
    </YStack>
  );
}
