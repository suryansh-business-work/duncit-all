import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import type { MutationWaSendMessageArgs } from '@duncit/gql-types';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { WaMessageForm, type WaMessageFormValues } from '../../../forms/wa-message';
import { useWaAction } from '../useWaAction';
import type { WaAccount } from '../waAccounts.gql';
import WaAccountSelect from '../WaAccountSelect';
import { WA_OPS_STATUS, WA_SEND_MESSAGE, type WaChatMessage } from '../waOps.gql';

interface Props {
  phone: string;
  /** The accounts a message can go out from. */
  accounts: readonly WaAccount[];
  leadId?: string;
  blockedReason?: string | null;
  initialText?: string;
  onSent: () => Promise<unknown>;
}

/** Writes to one person. A message the gateway refused stays in the box, with the reason above it. */
export default function Composer({ phone, accounts, leadId, blockedReason, initialText, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [accountId, setAccountId] = useState<string | null>(null);
  const { run, saving, error } = useWaAction('WaConversation');
  const [sendMessage] = useMutation<{ waSendMessage: WaChatMessage }, MutationWaSendMessageArgs>(WA_SEND_MESSAGE, {
    refetchQueries: [WA_OPS_STATUS],
  });

  const send = (values: WaMessageFormValues) =>
    run('send', async () => {
      const { data } = await sendMessage({
        variables: {
          input: {
            phone,
            ...(accountId ? { account_id: accountId } : {}),
            kind: values.kind,
            text: values.text || null,
            media_url: values.media_url || null,
            file_name: values.file_name || null,
            mime_type: values.mime_type || null,
          },
        },
      });
      await onSent();
      const message = data?.waSendMessage;
      if (message?.status === 'FAILED') throw new Error(message.error || t('crmWaGen.compose.notSent'));
      notify(t('crmWaGen.compose.sent'), 'success');
    });

  return (
    <Stack spacing={1.5}>
      {blockedReason ? <Alert severity="warning">{t('crmWaGen.compose.blocked', { vars: { reason: blockedReason } })}</Alert> : null}
      <WaAccountSelect
        label={t('crmWaGen.accounts.sendFrom')}
        accounts={accounts}
        value={accountId}
        anyLabel={t('crmWaGen.accounts.sendFromAuto')}
        onChange={setAccountId}
      />
      <WaMessageForm disabled={!!blockedReason} sending={saving} error={error} leadId={leadId} initialText={initialText} onSubmit={send} />
    </Stack>
  );
}
