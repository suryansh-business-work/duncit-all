import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { aiLimitCopyKeys, aiNoticeFacts, type AiLimitNotice } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { AiDialogActions } from './AiDialogActions';
import { AiRequestFields } from './AiRequestFields';
import { useAiRequestForm } from './useAiRequestForm';

type Step = 'notice' | 'form' | 'sent';

interface Props {
  notice: AiLimitNotice;
  onClose: () => void;
  onSeeUsage: () => void;
}

/**
 * "Your AI usage limit is reached", wherever in the app the AI call was: what
 * stopped it, when it starts again, and the request for more right there.
 * Tamagui twin of the MUI AiLimitDialog in @duncit/forms.
 */
export function AiLimitDialog({ notice, onClose, onSeeUsage }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [step, setStep] = useState<Step>('notice');
  const form = useAiRequestForm(() => setStep('sent'));
  const copy = aiLimitCopyKeys(notice);

  const footers: Record<Step, React.ReactNode> = {
    notice: (
      <YStack gap={8}>
        <AiDialogActions
          secondary={{
            label: t('aiLimits.dialog.seeUsage'),
            onPress: onSeeUsage,
            testID: 'ai-limit-usage',
          }}
          primary={{
            label: t('aiLimits.dialog.request'),
            onPress: () => setStep('form'),
            testID: 'ai-limit-request',
          }}
        />
      </YStack>
    ),
    form: (
      <AiDialogActions
        secondary={{
          label: t('aiLimits.request.cancel'),
          onPress: () => setStep('notice'),
          testID: 'ai-request-cancel',
        }}
        primary={{
          label: t('aiLimits.request.send'),
          onPress: form.send,
          testID: 'ai-request-send',
          loading: form.sending,
        }}
      />
    ),
    sent: (
      <DuncitButton
        testID="ai-limit-done"
        label={t('aiLimits.dialog.close')}
        onPress={onClose}
        fullWidth
      />
    ),
  };

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="ai-limit-dialog"
      title={step === 'form' ? t('aiLimits.request.title') : t(copy.title)}
      closeLabel={t('aiLimits.dialog.close')}
      variant="center"
      footer={footers[step]}
    >
      {step === 'notice' ? (
        <YStack gap={8}>
          <Text fontSize={15} color="$color">
            {t(copy.body)}
          </Text>
          {aiNoticeFacts(notice, t, formatDateTime).map((fact) => (
            <Text key={fact} fontSize={13} color="$muted">
              {fact}
            </Text>
          ))}
        </YStack>
      ) : null}
      {step === 'form' ? <AiRequestFields control={form.control} failure={form.failure} /> : null}
      {step === 'sent' ? (
        <Text testID="ai-request-sent" role="status" fontSize={14} color="$color">
          {t('aiLimits.request.sent')}
        </Text>
      ) : null}
    </DuncitDialog>
  );
}
