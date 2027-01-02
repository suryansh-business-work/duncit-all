import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack, YStack } from 'tamagui';

import { radii } from '@duncit/auth-tokens';
import { AppImage } from '@/components/AppImage';
import { Stars } from '@/components/details/ProductReviews/Stars';
import { DuncitButton } from '@/components/DuncitButton';
import { LabeledInput } from '@/components/LabeledInput';
import type { BrandProductReviewsDocument } from '@/graphql/brand-products';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

export type ProductReview = ResultOf<typeof BrandProductReviewsDocument>['productReviews'][number];

const THUMB = 56;

interface Props {
  review: ProductReview;
  onReply: (reviewId: string, reply: string) => Promise<void>;
}

/** One shopper's review and the brand's answer to it. Web twin: ReviewRow. */
export function ReviewReplyRow({ review, onReply }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const [reply, setReply] = useState(review.seller_reply ?? '');
  const [saving, setSaving] = useState(false);
  const testID = `product-review-${review.id}`;
  const votes = [
    { icon: 'thumb-up', label: t('partners.a11y.upVotes'), count: review.up_votes },
    { icon: 'thumb-down', label: t('partners.a11y.downVotes'), count: review.down_votes },
  ] as const;
  const send = () => {
    setSaving(true);
    fireAndForget(onReply(review.id, reply.trim()).finally(() => setSaving(false)));
  };
  return (
    <YStack gap={8} paddingVertical={12} testID={testID}>
      <XStack alignItems="center" gap={8}>
        <Text fontSize={14} fontWeight="700" color="$color">
          {review.user_name}
        </Text>
        <Stars value={review.rating} size={16} />
      </XStack>
      {review.comment ? (
        <Text fontSize={13} color="$color">
          {review.comment}
        </Text>
      ) : null}
      <XStack gap={8} flexWrap="wrap">
        {review.images.map((url) => (
          <AppImage
            key={url}
            source={{ uri: url }}
            accessibilityLabel={t('partners.listProductsPage.review')}
            style={{ width: THUMB, height: THUMB, borderRadius: radii.xs }}
          />
        ))}
      </XStack>
      <XStack gap={12}>
        {votes.map(({ icon, label, count }) => (
          <XStack
            key={icon}
            alignItems="center"
            gap={4}
            role="img"
            aria-label={`${label}: ${count}`}
          >
            <MaterialIcons name={icon} size={15} color={muted} />
            <Text fontSize={12} color="$muted">
              {count}
            </Text>
          </XStack>
        ))}
      </XStack>
      <LabeledInput
        testID={`${testID}-reply`}
        label={t('partners.listProductsPage.replyToThisReview')}
        value={reply}
        onChangeText={setReply}
        multiline
      />
      <XStack>
        <DuncitButton
          label={
            review.seller_reply
              ? t('partners.listProductsPage.updateReply')
              : t('partners.listProductsPage.reply')
          }
          variant="outline"
          size="sm"
          loading={saving}
          disabled={!reply.trim()}
          testID={`${testID}-send`}
          onPress={send}
        />
      </XStack>
    </YStack>
  );
}
