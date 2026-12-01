import { Text, XStack, YStack } from 'tamagui';
import {
  AI_STATE_KEYS,
  aiLimitUsd,
  aiPercent,
  aiUsageFacts,
  aiUsageHeadline,
  aiUsageMessageKey,
  type MyAiUsageView,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { AiUsageBreakdown } from './AiUsageBreakdown';
import { AiUsageRequests } from './AiUsageRequests';
import { STATE_COLORS } from './tones';

interface Props {
  usage: MyAiUsageView;
  onRequest: () => void;
}

/**
 * The member's own AI usage: how much of their limit is used, when it starts
 * again, what it went on and from where, and their requests for more. Tamagui
 * twin of the MUI AiUsagePanel in @duncit/forms.
 */
export function AiUsagePanel({ usage, onRequest }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const percent = aiPercent(usage.percent);
  const color = STATE_COLORS[usage.state];
  const meter = t('aiLimits.page.meter', { vars: { percent } });
  return (
    <YStack gap={16} testID="ai-usage-panel">
      <SurfaceCard gap={12}>
        <Text testID="ai-usage-headline" fontSize={17} fontWeight="600" color="$color">
          {aiUsageHeadline(usage, t)}
        </Text>
        <Text testID="ai-usage-state" fontSize={13} fontWeight="600" color={color}>
          {t(AI_STATE_KEYS[usage.state])}
        </Text>
        <YStack
          height={6}
          borderRadius={999}
          backgroundColor="$primarySoft"
          overflow="hidden"
          role="progressbar"
          aria-label={meter}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <YStack height={6} borderRadius={999} backgroundColor={color} width={`${percent}%`} />
        </YStack>
        <YStack gap={4}>
          {aiUsageFacts(usage, t, formatDateTime).map((fact) => (
            <Text key={fact} fontSize={13} color="$muted">
              {fact}
            </Text>
          ))}
        </YStack>
        <Text
          testID="ai-usage-message"
          role={usage.can_use ? 'status' : 'alert'}
          fontSize={14}
          color="$color"
        >
          {t(aiUsageMessageKey(usage), { vars: { name: usage.stopped_name } })}
        </Text>
        {usage.pending_request ? (
          <Text testID="ai-usage-pending" role="status" fontSize={14} color="$muted">
            {t('aiLimits.request.pending', {
              vars: { amount: aiLimitUsd(usage.pending_request.requested_usd) },
            })}
          </Text>
        ) : (
          <XStack>
            <DuncitButton
              testID="ai-usage-request"
              label={t('aiLimits.dialog.request')}
              onPress={onRequest}
            />
          </XStack>
        )}
      </SurfaceCard>
      {usage.subscription_calls > 0 ? (
        <SurfaceCard gap={4} testID="ai-usage-subscription">
          <Text fontSize={15} fontWeight="600" color="$color">
            {t('aiLimits.page.subscriptionTitle')}
          </Text>
          <Text fontSize={13} color="$muted">
            {t('aiLimits.page.subscriptionBody', { count: usage.subscription_calls })}
          </Text>
        </SurfaceCard>
      ) : null}
      <AiUsageBreakdown usage={usage} />
      <AiUsageRequests requests={usage.requests} />
    </YStack>
  );
}
