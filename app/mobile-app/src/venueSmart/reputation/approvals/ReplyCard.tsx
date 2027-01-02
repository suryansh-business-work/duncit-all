import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { VenueReplyStatus } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

import { HelpLine } from '../parts';
import type { ReviewReply } from '../useReputation';

interface Props {
  reply: ReviewReply;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}

/** One reply in the queue: its words, where it stands, and Approve / Discard while it waits. */
export function ReplyCard({ reply, busy, onApprove, onReject }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const testID = `reputation-reply-${reply.id}`;
  const meta = [
    t(`venueReputation.approvals.status.${reply.status}`),
    reply.created_at ? fmt.formatDateTime(reply.created_at) : '',
  ].filter(Boolean);

  return (
    <SurfaceCard testID={testID} gap={8}>
      <HelpLine testID={`${testID}-meta`} text={meta.join(' · ')} />
      {reply.ai_drafted ? (
        <XStack
          testID={`${testID}-ai`}
          alignSelf="flex-start"
          paddingHorizontal={8}
          paddingVertical={2}
          borderRadius={999}
          backgroundColor="$soft"
        >
          <Text fontSize={12} fontWeight="600" color="$color">
            {t('venueReputation.approvals.aiDrafted')}
          </Text>
        </XStack>
      ) : null}
      <Text fontSize={14} color="$color" lineHeight={20}>
        {reply.text}
      </Text>
      {reply.publish_error ? (
        <Text testID={`${testID}-publish-error`} role="alert" fontSize={13} color="$danger">
          {t('venueReputation.approvals.publishError', { vars: { error: reply.publish_error } })}
        </Text>
      ) : null}
      {reply.status === VenueReplyStatus.PendingApproval ? (
        <YStack gap={8}>
          <DuncitButton
            testID={`${testID}-approve`}
            label={t('venueReputation.approvals.approve')}
            fullWidth
            disabled={busy}
            onPress={onApprove}
          />
          <DuncitButton
            testID={`${testID}-reject`}
            label={t('venueReputation.approvals.reject')}
            variant="outline"
            tone="neutral"
            fullWidth
            disabled={busy}
            onPress={onReject}
          />
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
