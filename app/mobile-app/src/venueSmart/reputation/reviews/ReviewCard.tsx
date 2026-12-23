import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { VenueSmartReputationDeleteReplyDocument } from '../mutations';
import { HelpLine } from '../parts';
import type { GoogleReview } from '../useReputation';
import { ReplyDialog } from './ReplyDialog';
import type { ReplyAi } from './ReviewList';

interface Props {
  venueId: string;
  review: GoogleReview;
  ai: ReplyAi;
  /** The review as it now stands, and the sentence saying what changed. */
  onChanged: (review: GoogleReview, message: string) => void;
}

/** One Google review: who, how many stars, what they wrote, the venue's reply and what to do with it. */
export function ReviewCard({ venueId, review, ai, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const [dialog, setDialog] = useState<'reply' | 'delete' | null>(null);
  const action = useVenueSmartAction('deleteGoogleReply', t('venueReputation.common.failed'));
  const testID = `reputation-review-${review.name}`;
  const reviewer = review.reviewer || t('venueReputation.reviews.anonymous');
  const stars = t('venueReputation.common.stars', { vars: { count: review.rating } });
  const writeLabel = t(
    review.reply ? 'venueReputation.reviews.edit' : 'venueReputation.reviews.write',
  );

  const remove = async () => {
    const removed = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationDeleteReplyDocument,
        { venue_id: venueId, review_name: review.name },
        { auth: true },
      ),
    );
    if (!removed) return;
    setDialog(null);
    onChanged({ ...review, reply: '', reply_at: null }, t('venueReputation.reviews.deleted'));
  };

  return (
    <SurfaceCard testID={testID} gap={8}>
      <XStack justifyContent="space-between" gap={8}>
        <Text flexShrink={1} fontSize={15} fontWeight="600" color="$color">
          {reviewer}
        </Text>
        <Text fontSize={13} color="$muted">
          {fmt.formatDate(review.created_at)}
        </Text>
      </XStack>
      <Text fontSize={14} fontWeight="600" color="$accent">
        {stars}
      </Text>
      <Text fontSize={14} color={review.comment ? '$color' : '$muted'}>
        {review.comment || t('venueReputation.reviews.noComment')}
      </Text>
      {review.reply ? (
        <YStack
          testID={`${testID}-reply`}
          gap={2}
          padding={12}
          borderRadius={16}
          backgroundColor="$soft"
        >
          <Text fontSize={13} fontWeight="600" color="$color">
            {t('venueReputation.reviews.yourReply')}
          </Text>
          <Text fontSize={14} color="$color">
            {review.reply}
          </Text>
        </YStack>
      ) : null}
      {review.reply_pending ? (
        <HelpLine testID={`${testID}-pending`} text={t('venueReputation.reviews.pending')} />
      ) : null}
      <XStack flexWrap="wrap" gap={8}>
        <DuncitButton
          testID={`${testID}-write`}
          label={writeLabel}
          variant="outline"
          size="sm"
          accessibilityLabel={`${writeLabel}: ${reviewer}`}
          onPress={() => setDialog('reply')}
        />
        {review.reply ? (
          <DuncitButton
            testID={`${testID}-delete`}
            label={t('venueReputation.reviews.deleteReply')}
            variant="soft"
            tone="danger"
            size="sm"
            onPress={() => setDialog('delete')}
          />
        ) : null}
      </XStack>
      <ReplyDialog
        open={dialog === 'reply'}
        venueId={venueId}
        review={review}
        ai={ai}
        onClose={() => setDialog(null)}
        onSaved={() => {
          setDialog(null);
          onChanged(
            { ...review, reply_pending: true },
            t('venueReputation.reviews.sentForApproval'),
          );
        }}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        testID={`${testID}-delete-confirm`}
        title={t('venueReputation.reviews.deleteTitle')}
        message={action.error ?? t('venueReputation.reviews.deleteText')}
        confirmLabel={t('venueReputation.reviews.deleteReply')}
        cancelLabel={t('venueReputation.common.cancel')}
        destructive
        busy={action.busy}
        onConfirm={() => fireAndForget(remove())}
        onCancel={() => {
          action.clear();
          setDialog(null);
        }}
      />
    </SurfaceCard>
  );
}
