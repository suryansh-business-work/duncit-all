import { useMutation, useQuery } from '@apollo/client/react';
import { Box, Chip, LinearProgress, Paper, Rating, Stack, Typography } from '@mui/material';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';

import { useStoreSession } from '../../../app/providers/SessionProvider';
import { PRODUCT_REVIEWS, SUBMIT_REVIEW, type ProductReview, type StoreProduct } from '../../../graphql/product';
import { useStoreT } from '../../../i18n';
import { SPLIT_SX } from '../../../theme/layout';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { ReviewForm } from '../review-form';

const STARS = [5, 4, 3, 2, 1] as const;

/** Average, count and one bar per star (star_counts: index 0 = 1 star ... 4 = 5 stars). */
function StarBars({ product }: Readonly<{ product: StoreProduct }>) {
  const { t } = useStoreT();
  const total = product.star_counts.reduce((sum, n) => sum + n, 0);
  return (
    <Stack spacing={0.75} sx={{ minWidth: 240 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography sx={{ fontSize: '2.5rem', fontWeight: 800 }}>{product.rating.toFixed(1)}</Typography>
        <Stack>
          <Rating value={product.rating} precision={0.5} readOnly aria-hidden />
          <Typography variant="body2" color="text.secondary">
            {t('ecommStore.reviews.count', { count: product.rating_count })}
          </Typography>
        </Stack>
      </Stack>
      {STARS.map((star) => {
        const count = product.star_counts[star - 1] ?? 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <Stack key={star} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Stack direction="row" sx={{ alignItems: 'center', width: 32 }} aria-hidden>
              <Typography variant="body2">{star}</Typography>
              <StarRoundedIcon sx={{ fontSize: 14 }} />
            </Stack>
            <LinearProgress
              variant="determinate"
              value={pct}
              aria-label={t('ecommStore.reviews.starShare', { vars: { star, count } })}
              sx={{ flexGrow: 1, height: 8, borderRadius: 4, bgcolor: T.border, '& .MuiLinearProgress-bar': { bgcolor: T.ink } }}
            />
            <Typography variant="caption" sx={{ width: 32, textAlign: 'right' }}>
              {count}
            </Typography>
          </Stack>
        );
      })}
    </Stack>
  );
}

function ReviewItem({ review }: Readonly<{ review: ProductReview }>) {
  const { t } = useStoreT();
  const { formatDate } = useDateFormat();
  return (
    <Paper component="li" sx={{ p: 2, listStyle: 'none' }}>
      <Stack spacing={0.75}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 600 }}>{review.user_name}</Typography>
            {review.verified_buyer ? <Chip size="small" label={t('ecommStore.reviews.verifiedBuyer')} /> : null}
            {review.status === 'APPROVED' ? null : <Chip size="small" variant="outlined" label={t(review.status === 'PENDING' ? 'ecommStore.reviews.waiting' : 'ecommStore.reviews.notShown')} />}
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {formatDate(review.created_at)}
          </Typography>
        </Stack>
        <Rating value={review.rating} readOnly size="small" aria-label={t('ecommStore.rating.short', { vars: { rating: review.rating } })} />
        {review.comment ? <Typography sx={{ whiteSpace: 'pre-line' }}>{review.comment}</Typography> : null}
        {review.seller_reply ? (
          <Stack sx={{ bgcolor: T.page, borderRadius: 2, p: 1.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 800 }}>
              {t('ecommStore.reviews.sellerReply')}
            </Typography>
            <Typography variant="body2">{review.seller_reply}</Typography>
          </Stack>
        ) : null}
      </Stack>
    </Paper>
  );
}

/** Ratings summary, the reviews, and, for a signed-in shopper, the review form. */
export function ProductReviews({ product }: Readonly<{ product: StoreProduct }>) {
  const { t } = useStoreT();
  const { signedIn, openSignIn } = useStoreSession();
  const { data } = useQuery(PRODUCT_REVIEWS, { variables: { product_id: product.id } });
  const [submitReview] = useMutation(SUBMIT_REVIEW, { refetchQueries: ['EcommStoreProductReviews'] });
  const reviews = data?.storeProductReviews ?? [];
  return (
    <Box component="section" aria-labelledby="reviews-heading" sx={SPLIT_SX}>
      <Typography id="reviews-heading" variant="h2" sx={{ fontSize: { xs: '1.875rem', md: '2.25rem' } }}>
        {t('ecommStore.reviews.title')}
      </Typography>
      <Stack sx={{ gap: '20px', borderTop: 1, borderColor: T.border, pt: '20px' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: '20px', alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}>
          {product.rating_count > 0 ? <StarBars product={product} /> : <Typography>{t('ecommStore.reviews.none')}</Typography>}
          {signedIn ? null : (
            <DuncitButton variant="outlined" size="large" onClick={openSignIn} sx={{ flexShrink: 0 }}>
              {t('ecommStore.reviews.signInToWrite')}
            </DuncitButton>
          )}
        </Stack>
        {reviews.length > 0 ? (
          <Stack spacing={1.5} component="ul" sx={{ p: 0, m: 0 }}>
            {reviews.map((review) => (
              <ReviewItem key={review.id} review={review} />
            ))}
          </Stack>
        ) : null}
        {signedIn ? <ReviewForm title={t('ecommStore.reviews.write')} onSave={({ rating, comment }) => submitReview({ variables: { input: { product_id: product.id, rating, comment: comment || undefined } } })} /> : null}
      </Stack>
    </Box>
  );
}
