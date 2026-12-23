import { Text, XStack } from 'tamagui';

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
    reply.ai_drafted ? t('venueReputation.approvals.aiDrafted') : '',
    reply.created_at ? fmt.formatDateTime(reply.created_at) : '',
  ].filter(Boolean);

  return (
    <SurfaceCard testID={testID} gap={8}>
      <HelpLine testID={`${testID}-meta`} text={meta.join(' · ')} />
      <Text fontSize={14} color="$color" lineHeight={20}>
        {reply.text}
      </Text>
      {reply.publish_error ? (
        <Text testID={`${testID}-publish-error`} role="alert" fontSize={13} color="$danger">
          {t('venueReputation.approvals.publishError', { vars: { error: reply.publish_error } })}
        </Text>
      ) : null}
      {reply.status === VenueReplyStatus.PendingApproval ? (
        <XStack flexWrap="wrap" gap={8}>
          <DuncitButton
            testID={`${testID}-approve`}
            label={t('venueReputation.approvals.approve')}
            size="sm"
            disabled={busy}
            onPress={onApprove}
          />
          <DuncitButton
            testID={`${testID}-reject`}
            label={t('venueReputation.approvals.reject')}
            variant="outline"
            tone="danger"
            size="sm"
            disabled={busy}
            onPress={onReject}
          />
        </XStack>
      ) : null}
    </SurfaceCard>
  );
}
