import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack, YStack } from 'tamagui';

import { DeskBody } from '@/components/brand-studio/DeskBody';
import { Stars } from '@/components/details/ProductReviews/Stars';
import { SurfaceCard } from '@/components/SurfaceCard';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import {
  BrandProductReviewsDocument,
  ReplyToProductReviewDocument,
} from '@/graphql/brand-products';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { ReviewReplyRow } from './ReviewReplyRow';

/** A listing's rating and reviews, each with the brand's reply box. Web twin: ProductReviewsPanel. */
export function ProductReviews({
  productId,
  inSheet,
}: Readonly<{ productId: string; inSheet?: boolean }>) {
  const { t } = useTranslation();
  const [data, setData] = useState<ResultOf<typeof BrandProductReviewsDocument> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string>();
  const load = useCallback(async () => {
    setData(await graphqlRequest(BrandProductReviewsDocument, { id: productId }, { auth: true }));
    setError(null);
  }, [productId]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, t('mweb.brandOrders.loadFailed'))),
  });
  const reply = async (reviewId: string, text: string) => {
    setReplyError(undefined);
    try {
      await graphqlRequest(
        ReplyToProductReviewDocument,
        { id: reviewId, reply: text },
        { auth: true },
      );
      await refetch();
    } catch (err) {
      setReplyError(toErrorMessage(err, t('partners.listProductsPage.couldNotSaveYourReply')));
    }
  };
  const reviews = data?.productReviews ?? [];
  const summary = data?.productReviewSummary;
  return (
    <SurfaceCard gap={12} testID="product-reviews">
      {inSheet ? null : (
        <Text role="heading" fontSize={18} fontWeight="700" color="$color">
          {t('partners.listProductsPage.ratingsAndReviews')}
        </Text>
      )}
      {summary && summary.total > 0 ? (
        <XStack alignItems="center" gap={8}>
          <Stars value={Math.round(summary.average_rating)} size={18} />
          <Text fontSize={13} color="$muted" testID="product-reviews-summary">
            {t('partners.listProductsPage.reviewCount', {
              count: summary.total,
              vars: { rating: summary.average_rating },
            })}
          </Text>
        </XStack>
      ) : null}
      <FieldError message={replyError} testID="product-reviews-reply-error" />
      <DeskBody
        isLoading={isLoading}
        error={error}
        isEmpty={reviews.length === 0}
        emptyTitle={t('partners.listProductsPage.noReviews')}
        emptyIcon="rate-review"
        onRetry={() => fireAndForget(refetch())}
        testID="product-reviews-body"
      >
        {reviews.map((review, index) => (
          <YStack key={review.id} borderTopWidth={index === 0 ? 0 : 1} borderColor="$borderColor">
            <ReviewReplyRow review={review} onReply={reply} />
          </YStack>
        ))}
      </DeskBody>
    </SurfaceCard>
  );
}
