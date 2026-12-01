import { useState } from 'react';
import { Text } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { useTranslation } from '@/hooks/useTranslation';
import { AiDialogActions } from './AiDialogActions';
import { AiRequestFields } from './AiRequestFields';
import { useAiRequestForm } from './useAiRequestForm';

interface Props {
  onClose: () => void;
  /** The request was filed: the page reads the usage again. */
  onSent: () => void;
}

/** "Request more AI usage", opened from the AI usage screen. Mounted only while open. */
export function AiUsageRequestDialog({ onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const form = useAiRequestForm(() => {
    setSent(true);
    onSent();
  });
  const footer = sent ? (
    <DuncitButton
      testID="ai-request-done"
      label={t('aiLimits.dialog.close')}
      onPress={onClose}
      fullWidth
    />
  ) : (
    <AiDialogActions
      secondary={{
        label: t('aiLimits.request.cancel'),
        onPress: onClose,
        testID: 'ai-request-cancel',
      }}
      primary={{
        label: t('aiLimits.request.send'),
        onPress: form.send,
        testID: 'ai-request-send',
        loading: form.sending,
      }}
    />
  );
  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="ai-request-dialog"
      title={t('aiLimits.request.title')}
      closeLabel={t('aiLimits.dialog.close')}
      variant="center"
      footer={footer}
    >
      {sent ? (
        <Text testID="ai-request-sent" role="status" fontSize={14} color="$color">
          {t('aiLimits.request.sent')}
        </Text>
      ) : (
        <AiRequestFields control={form.control} failure={form.failure} />
      )}
    </DuncitDialog>
  );
}
