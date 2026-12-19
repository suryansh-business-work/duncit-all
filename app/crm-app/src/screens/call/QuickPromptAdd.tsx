import { useState } from 'react';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { CallPromptForm, callPromptDefaults, type CallPromptValues } from '@/forms/call-prompt';
import { CrmAppCreateCallPromptDocument } from '@/graphql/callPrompts';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

interface Props {
  /** Called with the new prompt's id once it is saved. */
  onAdded: (id: string) => Promise<void>;
  onCancel: () => void;
}

/**
 * Add Static Content from the AI Call sheet, when there is no active prompt
 * to call with: the Static Content form and its create mutation, then back to
 * the call with the new prompt picked.
 */
export function QuickPromptAdd({ onAdded, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const save = async (values: CallPromptValues) => {
    setError(null);
    try {
      const { createCrmCallPrompt } = await gqlRequest(CrmAppCreateCallPromptDocument, {
        input: values,
      });
      await onAdded(createCrmCallPrompt.id);
    } catch (error_) {
      setError(errorMessage(error_, t('crmApp.common.saveFailed')));
    }
  };
  return (
    <YStack gap="$3" testID="ai-call-quick-prompt">
      <Text fontWeight="700">{t('crm.callPrompts.add')}</Text>
      {error ? <AuthAlert message={error} testID="ai-call-quick-prompt-error" /> : null}
      <CallPromptForm
        values={callPromptDefaults}
        submitLabel={t('crm.common.add')}
        onSubmit={save}
      />
      <DuncitButton
        label={t('shell.common.cancel')}
        onPress={onCancel}
        variant="ghost"
        fullWidth
        testID="ai-call-quick-prompt-cancel"
      />
    </YStack>
  );
}
