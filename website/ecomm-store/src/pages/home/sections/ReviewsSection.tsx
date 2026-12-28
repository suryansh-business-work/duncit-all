import { Link as RouterLink } from 'react-router';
import { Box, Link, Rating, Stack, Typography } from '@mui/material';

import { Rail } from '../../../components/rail';
import { StoreImage } from '../../../components/StoreImage';
import { WriteReviewButton } from '../../../components/WriteReviewButton';
import type { StoreFeedbackSource, StoreHomeReview } from '../../../graphql/catalog';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { SectionProps } from './types';

/** Where a review of the store was first said; one written here needs no word about it. */
const SOURCE_KEYS: Record<Exclude<StoreFeedbackSource, 'STORE'>, string> = {
  INSTAGRAM: 'ecommStore.home.viaInstagram',
  WHATSAPP: 'ecommStore.home.viaWhatsapp',
  GOOGLE: 'ecommStore.home.viaGoogle',
  EMAIL: 'ecommStore.home.viaEmail',
  IN_PERSON: 'ecommStore.home.viaInPerson',
  SAMPLE: 'ecommStore.home.sampleReview',
};

/** One shopper's words, who wrote them, and the product they are about, if any. */
function ReviewCard({ review }: Readonly<{ review: StoreHomeReview }>) {
  const { t } = useStoreT();
  return (
    <Stack component="figure" sx={{ m: 0, height: '100%', bgcolor: T.brandTint, borderRadius: `${T.radius.card}px`, p: { xs: '22px', md: '28px' }, gap: '16px' }}>
      <Rating value={review.rating} readOnly getLabelText={(value) => t('ecommStore.home.stars', { count: value })} sx={{ color: T.ink }} />
      <Typography component="blockquote" sx={{ m: 0, fontSize: '1.0625rem', flexGrow: 1 }}>
        {review.comment}
      </Typography>
      <Stack component="figcaption" direction="row" sx={{ alignItems: 'center', gap: '14px' }}>
        {review.product_slug ? (
          <Box sx={{ width: 56, flexShrink: 0, bgcolor: T.surface, borderRadius: '12px', overflow: 'hidden' }}>
            <StoreImage src={review.product_image_url} alt="" width={56} height={56} />
          </Box>
        ) : null}
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>{review.reviewer || t('ecommStore.home.shopper')}</Typography>
          {review.product_slug ? (
            <Link component={RouterLink} to={paths.product(review.product_slug)} sx={{ color: T.muted, fontSize: '0.9375rem' }}>
              {review.product_title}
            </Link>
          ) : null}
          {review.source === 'STORE' ? null : <Typography sx={{ color: T.muted, fontSize: '0.9375rem' }}>{t(SOURCE_KEYS[review.source])}</Typography>}
        </Box>
      </Stack>
    </Stack>
  );
}

/** REVIEWS: what shoppers wrote; until someone has, the way to be the first. */
export function ReviewsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const title = section.title || t('ecommStore.home.reviews');
  if (section.reviews.length > 0) {
    return <Rail title={title} subtitle={section.subtitle} actions={<WriteReviewButton />} cardWidth={{ xs: 290, md: 400 }} items={section.reviews.map((review) => ({ key: review.id, node: <ReviewCard review={review} /> }))} />;
  }
  return (
    <Stack component="section" aria-label={title} sx={{ alignItems: 'center', textAlign: 'center', bgcolor: T.brandTint, borderRadius: `${T.radius.card}px`, px: '20px', py: { xs: '44px', md: '64px' }, gap: '16px' }}>
      <Typography variant="h2">{title}</Typography>
      <Typography sx={{ color: T.muted, maxWidth: '34em' }}>{t('ecommStore.home.firstReview')}</Typography>
      <WriteReviewButton prominent />
    </Stack>
  );
}
