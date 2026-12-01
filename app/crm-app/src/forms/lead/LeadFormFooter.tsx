import { Text, XStack, YStack } from 'tamagui';
import type { CrmFieldIssue } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { Notice } from '@/components/email-templates/Notice';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadKind } from '@/features/leads/leadKinds';
import { LeadErrorSummary } from './LeadErrorSummary';
import type { SavingAction } from './useLeadFormSubmit';

interface Props {
  kind: LeadKind;
  /** Null = a new lead. */
  leadId: string | null;
  issues: readonly CrmFieldIssue[];
  /** The server's refusal of the last save. */
  status: string | null;
  /** Said after Save and continue. */
  notice: string | null;
  onCloseNotice: () => void;
  saving: SavingAction | null;
  onSave: () => void;
  onSaveAndContinue: () => void;
}

/**
 * The form's foot: what stops the save, what was saved, and the two buttons.
 * While one save runs the other is off, so a lead is never written twice.
 */
export function LeadFormFooter({
  kind,
  leadId,
  issues,
  status,
  notice,
  onCloseNotice,
  saving,
  onSave,
  onSaveAndContinue,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const invalid = issues.length > 0;
  return (
    <YStack flex={1} gap="$2">
      <LeadErrorSummary kind={kind} issues={issues} />
      {status ? (
        <Text color="$danger" role="alert" testID="lead-save-error">
          {status}
        </Text>
      ) : null}
      {notice && !status && !invalid ? (
        <Notice tone="success" onClose={onCloseNotice} testID="lead-saved-notice">
          {notice}
        </Notice>
      ) : null}
      <XStack gap="$2">
        <YStack flex={1}>
          <DuncitButton
            label={leadId ? t('crm.forms.updateAndContinue') : t('crm.forms.createAndContinue')}
            onPress={onSaveAndContinue}
            variant="outline"
            loading={saving === 'continue'}
            disabled={invalid || saving !== null}
            fullWidth
            testID="lead-save-continue"
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            label={leadId ? t('crmApp.editor.save') : t('crmApp.editor.create')}
            onPress={onSave}
            loading={saving === 'save'}
            disabled={invalid || saving !== null}
            fullWidth
            testID="lead-save"
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
