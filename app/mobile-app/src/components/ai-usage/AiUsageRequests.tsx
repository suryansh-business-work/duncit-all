import { Text, XStack, YStack } from 'tamagui';
import { AI_REQUEST_STATUS_KEYS, aiRequestAmounts, type AiUsageRequest } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

/** The member's latest requests for more, with the admins' answer. */
export function AiUsageRequests({ requests }: Readonly<{ requests: readonly AiUsageRequest[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (requests.length === 0) return null;
  return (
    <SurfaceCard gap={12} testID="ai-usage-requests">
      <Text fontSize={15} fontWeight="600" color="$color">
        {t('aiLimits.page.requests')}
      </Text>
      {requests.map((request) => (
        <YStack key={request.id} gap={2}>
          <XStack gap={12} justifyContent="space-between">
            <Text flex={1} fontSize={13} color="$color">
              {aiRequestAmounts(request, t)}
            </Text>
            <Text fontSize={13} fontWeight="600" color="$muted">
              {t(AI_REQUEST_STATUS_KEYS[request.status])}
            </Text>
          </XStack>
          <Text fontSize={12.5} color="$muted">
            {`${formatDateTime(request.created_at)} · ${request.reason}`}
          </Text>
          {request.decision_note ? (
            <Text fontSize={12.5} color="$color">
              {request.decision_note}
            </Text>
          ) : null}
        </YStack>
      ))}
    </SurfaceCard>
  );
}
