import type { ReactNode } from 'react';
import { Box, Skeleton, Stack } from '@mui/material';

import { useStoreT } from '../i18n';
import { FULL_BLEED_SX, SECTION_GAP } from '../theme/layout';
import { STORE_TOKENS as T } from '../theme/tokens';
import { ProductGridList } from './ProductGrid';

type SkeletonOf = 'home' | 'shelf' | 'product' | 'cards';

const CARDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const ROUND = CARDS.slice(0, 7);

const BLOCK_SX = { bgcolor: T.brandTint, transform: 'none' } as const;

/** A product card's shape: its photo, two lines and the price. */
function CardShapes({ count }: Readonly<{ count: number }>) {
  return (
    <ProductGridList>
      {CARDS.slice(0, count).map((key) => (
        <li key={key}>
          <Skeleton variant="rectangular" sx={{ ...BLOCK_SX, height: 'auto', aspectRatio: '296 / 360', borderRadius: `${T.radius.card}px` }} />
          <Skeleton sx={{ ...BLOCK_SX, height: 18, mt: '16px', width: '90%' }} />
          <Skeleton sx={{ ...BLOCK_SX, height: 18, mt: '8px', width: '55%' }} />
          <Skeleton sx={{ ...BLOCK_SX, height: 24, mt: '14px', width: '35%' }} />
        </li>
      ))}
    </ProductGridList>
  );
}

const HeadingShape = () => <Skeleton sx={{ ...BLOCK_SX, height: 44, width: { xs: '60%', md: 320 } }} />;

const SHAPES: Readonly<Record<SkeletonOf, () => ReactNode>> = {
  home: () => (
    <Stack sx={{ gap: SECTION_GAP }}>
      <Skeleton variant="rectangular" sx={{ ...FULL_BLEED_SX, ...BLOCK_SX, height: { xs: 560, sm: 440, md: 500 } }} />
      <Stack direction="row" sx={{ gap: '24px', overflow: 'hidden' }}>
        {ROUND.map((key) => (
          <Skeleton key={key} variant="circular" sx={{ ...BLOCK_SX, flex: '0 0 auto', width: { xs: 96, md: 165 }, height: { xs: 96, md: 165 } }} />
        ))}
      </Stack>
      <CardShapes count={4} />
    </Stack>
  ),
  shelf: () => (
    <>
      <HeadingShape />
      <Stack direction="row" sx={{ gap: '12px', my: { xs: '22px', md: '36px' }, overflow: 'hidden' }}>
        {ROUND.slice(0, 5).map((key) => (
          <Skeleton key={key} variant="rounded" sx={{ ...BLOCK_SX, flex: '0 0 auto', width: 112, height: 44, borderRadius: `${T.radius.pill}px` }} />
        ))}
      </Stack>
      <CardShapes count={8} />
    </>
  ),
  cards: () => <CardShapes count={8} />,
  product: () => (
    <Box sx={{ display: 'grid', gap: { xs: '28px', md: '72px' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, pt: '28px' }}>
      <Skeleton variant="rectangular" sx={{ ...BLOCK_SX, height: { xs: 400, md: 660 }, borderRadius: `${T.radius.card}px` }} />
      <Stack sx={{ gap: '18px' }}>
        <HeadingShape />
        <Skeleton sx={{ ...BLOCK_SX, height: 20, width: '80%' }} />
        <Skeleton sx={{ ...BLOCK_SX, height: 36, width: '30%' }} />
        <Skeleton variant="rounded" sx={{ ...BLOCK_SX, height: 52, borderRadius: `${T.radius.pill}px`, mt: '20px' }} />
      </Stack>
    </Box>
  ),
};

/** The page's own shape while its content is on the way, so nothing jumps when it lands. Read out once, as "Loading". */
export function PageSkeleton({ of }: Readonly<{ of: SkeletonOf }>) {
  const { t } = useStoreT();
  return (
    <Box role="status" aria-live="polite" aria-label={t('ecommStore.common.loading')} data-testid="page-skeleton">
      <Box aria-hidden>{SHAPES[of]()}</Box>
    </Box>
  );
}
