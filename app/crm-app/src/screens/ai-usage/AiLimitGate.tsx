import { useState } from 'react';
import { Text } from 'tamagui';
import { aiLimitCopyKeys, aiNoticeFacts } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { AiUsageRequestForm } from '@/forms/ai-usage-request';
import { useTranslation } from '@/hooks/useTranslation';
import { navigationRef } from '@/navigation/navigationRef';
import { useAiLimitStore } from '@/stores/aiLimit.store';

/**
 * "AI usage limit reached", over every screen: what stopped the AI call, when
 * it starts again, and the request for more — the CRM portal's dialog. Sending
 * the request opens the AI usage screen, where it shows as waiting.
 */
export function AiLimitGate() {
  const { t } = useTranslation();
  const notice = useAiLimitStore((s) => s.notice);
  const close = useAiLimitStore((s) => s.close);
  const [asking, setAsking] = useState(false);

  if (asking) {
    return (
      <AiUsageRequestForm
        onCancel={() => setAsking(false)}
        onSent={() => {
          setAsking(false);
          if (navigationRef.isReady()) navigationRef.navigate('AiUsage');
        }}
      />
    );
  }
  if (!notice) return null;
  const copy = aiLimitCopyKeys(notice);
  return (
    <ConfirmDialog
      open
      title={t(copy.title)}
      message={t(copy.body)}
      confirmLabel={t('aiLimits.dialog.request')}
      cancelLabel={t('aiLimits.dialog.close')}
      onConfirm={() => {
        close();
        setAsking(true);
      }}
      onCancel={close}
      testID="ai-limit-dialog"
    >
      {aiNoticeFacts(notice, t, displayDateTime).map((fact) => (
        <Text key={fact} color="$muted" fontSize="$3">
          {fact}
        </Text>
      ))}
    </ConfirmDialog>
  );
}
