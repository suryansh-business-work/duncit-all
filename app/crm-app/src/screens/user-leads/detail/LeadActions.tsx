import { useState } from 'react';
import { Linking } from 'react-native';
import { XStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { announceLeadDeleted } from '@/features/wa-leads/leadEvents';
import type { LeadDetail } from '@/features/wa-leads/leadRules';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppDeleteUserLeadDocument } from '@/graphql/userLeads';
import { useTranslation } from '@/hooks/useTranslation';
import { dialNumber, whatsappUrl } from '@/services/dialer';
import { gqlRequest } from '@/services/graphql.client';

const SCOPE = 'crm-app/UserLeadDetail';

interface Props {
  lead: LeadDetail;
  onEdit: () => void;
  onDeleted: () => void;
}

/** Call or WhatsApp the lead, edit it, or delete it after a yes. */
export function LeadActions({ lead, onEdit, onDeleted }: Readonly<Props>) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const { run, busy, error } = useWaAction('UserLeadDetail');
  const remove = () =>
    run('delete', async () => {
      await gqlRequest(CrmAppDeleteUserLeadDocument, { id: lead.id });
      setConfirming(false);
      announceLeadDeleted();
      onDeleted();
    });
  return (
    <>
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crmApp.userLeads.call')}
          onPress={() => fireAndForget(dialNumber(`+${lead.phone}`), logs.crmApp, SCOPE, 'call')}
          size="sm"
          testID="user-lead-call"
        />
        <DuncitButton
          label={t('crmApp.userLeads.whatsapp')}
          onPress={() =>
            fireAndForget(Linking.openURL(whatsappUrl(lead.phone)), logs.crmApp, SCOPE, 'whatsapp')
          }
          variant="outline"
          size="sm"
          testID="user-lead-whatsapp"
        />
        <DuncitButton
          label={t('crmApp.editor.edit')}
          onPress={onEdit}
          variant="outline"
          size="sm"
          testID="user-lead-edit"
        />
        <DuncitButton
          label={t('crmApp.userLeads.delete')}
          onPress={() => setConfirming(true)}
          variant="ghost"
          tone="danger"
          size="sm"
          testID="user-lead-delete"
        />
      </XStack>
      <ConfirmDialog
        open={confirming}
        title={t('crmWaLeads.remove.title', { count: 1 })}
        message={t('crmWaLeads.remove.body', { count: 1 })}
        confirmLabel={t('shell.common.delete')}
        cancelLabel={t('shell.common.cancel')}
        danger
        busy={busy !== null}
        error={error}
        onConfirm={() => fireAndForget(remove(), logs.crmApp, SCOPE, 'delete')}
        onCancel={() => setConfirming(false)}
        testID="user-lead-delete-dialog"
      />
    </>
  );
}
