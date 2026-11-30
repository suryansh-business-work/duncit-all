import { XStack, YStack } from 'tamagui';
import { waNumberStatusView } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { LeadDetail } from '@/features/wa-leads/leadRules';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppCheckUserLeadNumberDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { CodeChip } from '@/screens/wa/CodeChip';
import { gqlRequest } from '@/services/graphql.client';

interface Props {
  lead: LeadDetail;
  /** The number was checked, so the lead is read again. */
  onChecked: () => void;
}

/** Asks WhatsApp whether the lead's number is on it. */
export function NumberCheck({ lead, onChecked }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, busy, error } = useWaAction('UserLeadNumber');
  const check = () =>
    run('check', async () => {
      await gqlRequest(CrmAppCheckUserLeadNumberDocument, { id: lead.id });
      onChecked();
    });
  return (
    <YStack gap="$2" marginTop="$2">
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <DuncitButton
          label={t('crmWaLeads.detail.checkNumber')}
          onPress={() => fireAndForget(check(), logs.crmApp, 'crm-app/UserLeadNumber', 'check')}
          variant="outline"
          size="sm"
          loading={busy !== null}
          testID="wa-number-check"
        />
        <CodeChip view={waNumberStatusView(lead.number_status)} testID="wa-number-status" />
      </XStack>
      {error ? <StatusBox tone="danger" message={error} testID="wa-number-error" /> : null}
    </YStack>
  );
}
