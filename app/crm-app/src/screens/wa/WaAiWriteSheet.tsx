import { useEffect, useState } from 'react';
import { Label, Text, TextArea, YStack } from 'tamagui';
import { WA_FORM_LIMITS } from '@duncit/forms/schemas';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { useWaAction } from '@/features/wa/useWaAction';
import { WaAiWriteForm, type WaAiMessageValues } from '@/forms/wa-ai-write';
import { CrmAppWaAiWriteDocument } from '@/graphql/waOps';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';
import { gqlRequest } from '@/services/graphql.client';

interface Props {
  open: boolean;
  /** The lead to write to personally; without it the text keeps its placeholders. */
  leadId?: string;
  onClose: () => void;
  onUse: (text: string) => void;
}

/** AI drafts a message from a goal; the person edits it and takes it into the message box. */
export function WaAiWriteSheet({ open, leadId, onClose, onUse }: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const { run, busy, error, clearError } = useWaAction('WaAiWrite');

  // A draft belongs to one opening of the sheet.
  useEffect(() => {
    if (open) return;
    setDraft('');
    clearError();
  }, [open, clearError]);

  const ask = (values: WaAiMessageValues) =>
    run('write', async () => {
      const { waAiWriteMessage } = await gqlRequest(CrmAppWaAiWriteDocument, {
        input: {
          goal: values.goal,
          tone: values.tone || null,
          language: values.language || null,
          lead_id: leadId ?? null,
        },
      });
      setDraft(waAiWriteMessage.text);
    });

  return (
    <LeadListSheet
      open={open}
      title={t('crmWaGen.ai.title')}
      onClose={onClose}
      busy={busy !== null}
      testID="wa-ai-sheet"
    >
      <Text color="$muted">{t('crmWaGen.ai.intro')}</Text>
      {error ? (
        <TabAlert tone="danger" testID="wa-ai-write-error">
          {error}
        </TabAlert>
      ) : null}
      <WaAiWriteForm
        busy={busy !== null}
        again={draft !== ''}
        onSubmit={(values) =>
          fireAndForget(ask(values), logs.crmApp, 'crm-app/WaAiWrite', 'submit')
        }
      />
      {draft === '' ? null : (
        <YStack gap="$2">
          <Label fontWeight="600">{t('crmWaGen.ai.result')}</Label>
          <TextArea
            value={draft}
            onChangeText={setDraft}
            maxLength={WA_FORM_LIMITS.text}
            aria-label={t('crmWaGen.ai.result')}
            borderColor="$inputBorder"
            minHeight={140}
            testID="wa-ai-result-text"
          />
          <DuncitButton
            label={t('crmWaGen.ai.use')}
            onPress={() => onUse(draft.trim())}
            disabled={draft.trim() === '' || busy !== null}
            fullWidth
            testID="wa-ai-use"
          />
        </YStack>
      )}
    </LeadListSheet>
  );
}
