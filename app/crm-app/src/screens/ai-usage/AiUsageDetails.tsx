import { Text, XStack, YStack } from 'tamagui';
import {
  AI_REQUEST_STATUS_KEYS,
  aiRequestAmounts,
  aiTopLines,
  aiUsageLineText,
  type AiUsageLine,
  type AiUsageRequest,
  type MyAiUsageView,
} from '@duncit/utils';

import { Card } from '@/components/Card';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';

function Lines({ title, lines }: Readonly<{ title: string; lines: readonly AiUsageLine[] }>) {
  const { t } = useTranslation();
  if (lines.length === 0) return null;
  return (
    <Card title={title}>
      {lines.map((line) => (
        <XStack key={line.key} gap="$3" justifyContent="space-between">
          <Text flex={1}>{line.name}</Text>
          <Text color="$muted">{aiUsageLineText(line, t)}</Text>
        </XStack>
      ))}
    </Card>
  );
}

function Requests({ requests }: Readonly<{ requests: readonly AiUsageRequest[] }>) {
  const { t } = useTranslation();
  if (requests.length === 0) return null;
  return (
    <Card title={t('aiLimits.page.requests')} testID="ai-usage-requests">
      {requests.map((request) => (
        <YStack key={request.id} gap="$1">
          <XStack gap="$3" justifyContent="space-between">
            <Text flex={1}>{aiRequestAmounts(request, t)}</Text>
            <Text color="$muted" fontWeight="700">
              {t(AI_REQUEST_STATUS_KEYS[request.status])}
            </Text>
          </XStack>
          <Text color="$muted" fontSize="$2">
            {`${displayDateTime(request.created_at)} · ${request.reason}`}
          </Text>
          {request.decision_note ? <Text fontSize="$2">{request.decision_note}</Text> : null}
        </YStack>
      ))}
    </Card>
  );
}

/** What the usage went on, the person's own AI subscription, and their requests for more. */
export function AiUsageDetails({ usage }: Readonly<{ usage: MyAiUsageView }>) {
  const { t } = useTranslation();
  const features = aiTopLines(usage.by_feature);
  return (
    <>
      {usage.subscription_calls > 0 ? (
        <Card title={t('aiLimits.page.subscriptionTitle')} testID="ai-usage-subscription">
          <Text color="$muted">
            {t('aiLimits.page.subscriptionBody', { count: usage.subscription_calls })}
          </Text>
        </Card>
      ) : null}
      {features.length === 0 ? (
        <Text color="$muted" testID="ai-usage-empty">
          {t('aiLimits.page.empty')}
        </Text>
      ) : (
        <>
          <Lines title={t('aiLimits.page.byFeature')} lines={features} />
          <Lines title={t('aiLimits.page.byApp')} lines={aiTopLines(usage.by_app)} />
          <Lines title={t('aiLimits.page.byDevice')} lines={aiTopLines(usage.by_device)} />
        </>
      )}
      <Requests requests={usage.requests} />
    </>
  );
}
