import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Stack, useMediaQuery } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';

import type { StoreProductCard } from '../graphql/catalog';
import { useStoreT } from '../i18n';
import { GUTTER } from '../theme/layout';
import { CircleButton } from './CircleButton';
import { ProductCard } from './product-card';
import { SectionHeading } from './SectionHeading';

const EDGE_SLACK = 4;
const CARD_WIDTH = { xs: 230, md: 296 } as const;

/** The rail runs to the window's right edge, so a cut-off card says there is more. */
const TRACK_SX = {
  listStyle: 'none',
  gap: { xs: '14px', md: '20px' },
  m: 0,
  p: 0,
  pr: GUTTER,
  mr: { xs: '-20px', md: '-80px' },
  overflowX: 'auto',
  scrollSnapType: 'x mandatory',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
} as const;

interface ProductSliderProps {
  title: string;
  subtitle?: string;
  /** "View all" target; omitted hides the link. */
  viewAll?: string;
  products: StoreProductCard[];
}

/**
 * A titled rail of product cards: snap scrolling and touch drag, with arrows
 * beside the title on a desktop that switch off at either end and hide when
 * everything fits. The arrows scroll instantly for someone who asked for
 * reduced motion.
 */
export function ProductSlider({ title, subtitle, viewAll, products }: Readonly<ProductSliderProps>) {
  const { t } = useStoreT();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= EDGE_SLACK,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - EDGE_SLACK,
    });
  }, []);

  useEffect(() => {
    measure();
    globalThis.addEventListener('resize', measure);
    return () => globalThis.removeEventListener('resize', measure);
  }, [measure, products.length]);

  const scroll = (direction: 1 | -1) => {
    const el = track.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: reducedMotion ? 'auto' : 'smooth' });
  };
  const fits = edges.start && edges.end;
  const arrows = fits ? null : (
    <Stack direction="row" sx={{ gap: '12px', display: { xs: 'none', md: 'flex' } }}>
      <CircleButton aria-label={t('ecommStore.slider.previous', { vars: { name: title } })} disabled={edges.start} onClick={() => scroll(-1)} sx={{ width: 48, height: 48 }}>
        <ChevronLeftRoundedIcon />
      </CircleButton>
      <CircleButton aria-label={t('ecommStore.slider.next', { vars: { name: title } })} disabled={edges.end} onClick={() => scroll(1)} sx={{ width: 48, height: 48 }}>
        <ChevronRightRoundedIcon />
      </CircleButton>
    </Stack>
  );

  return (
    <Box component="section" aria-label={title}>
      <SectionHeading title={title} subtitle={subtitle} viewAll={viewAll} actions={arrows} />
      <Stack ref={track} component="ul" direction="row" aria-label={title} tabIndex={0} onScroll={measure} sx={TRACK_SX}>
        {products.map((product) => (
          <Box component="li" key={product.id} sx={{ flex: { xs: `0 0 ${CARD_WIDTH.xs}px`, md: `0 0 ${CARD_WIDTH.md}px` }, scrollSnapAlign: 'start' }}>
            <ProductCard product={product} />
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
