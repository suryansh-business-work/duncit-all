import { Text, YStack } from 'tamagui';
import {
  AI_STATE_KEYS,
  AI_STATE_TONES,
  aiLimitUsd,
  aiPercent,
  aiUsageFacts,
  aiUsageHeadline,
  aiUsageMessageKey,
  type MyAiUsageView,
} from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ProgressLine } from '@/components/ProgressLine';
import { ToneChip } from '@/components/ToneChip';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';

const LINE = {
  success: 'success',
  warning: 'warning',
  error: 'danger',
  info: 'accentText',
} as const;

interface Props {
  usage: MyAiUsageView;
  onRequest: () => void;
}

/** How much of the limit is used, when it starts again, and the way to ask for more. */
export function AiUsageSummary({ usage, onRequest }: Readonly<Props>) {
  const { t } = useTranslation();
  const tone = AI_STATE_TONES[usage.state];
  const percent = aiPercent(usage.percent);
  return (
    <Card title={aiUsageHeadline(usage, t)} testID="ai-usage-summary">
      <YStack alignItems="flex-start">
        <ToneChip label={t(AI_STATE_KEYS[usage.state])} tone={tone} testID="ai-usage-state" />
      </YStack>
      <ProgressLine
        value={percent}
        label={t('aiLimits.page.meter', { vars: { percent } })}
        tone={LINE[tone]}
      />
      {aiUsageFacts(usage, t, displayDateTime).map((fact) => (
        <Text key={fact} color="$muted" fontSize="$3">
          {fact}
        </Text>
      ))}
      <Text role={usage.can_use ? 'status' : 'alert'} testID="ai-usage-message">
        {t(aiUsageMessageKey(usage), { vars: { name: usage.stopped_name } })}
      </Text>
      {usage.pending_request ? (
        <Text color="$muted" role="status" testID="ai-usage-pending">
          {t('aiLimits.request.pending', {
            vars: { amount: aiLimitUsd(usage.pending_request.requested_usd) },
          })}
        </Text>
      ) : (
        <DuncitButton
          label={t('aiLimits.dialog.request')}
          onPress={onRequest}
          testID="ai-usage-request"
        />
      )}
    </Card>
  );
}
