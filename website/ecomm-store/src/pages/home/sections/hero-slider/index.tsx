import { useId } from 'react';
import { Box, Stack } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';

import { CircleButton } from '../../../../components/CircleButton';
import { useStoreT } from '../../../../i18n';
import { paths } from '../../../../lib/paths';
import { useSwipe } from '../../../../lib/useSwipe';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import type { SectionProps } from '../types';
import { CarouselTabs } from './CarouselTabs';
import { SlideView } from './SlideView';
import { useCarousel } from './useCarousel';

const CONTROL_SX = { width: 48, height: 48 } as const;
/** A phone has a swipe and the tabs instead. */
const ARROW_SX = { ...CONTROL_SX, display: { xs: 'none', md: 'inline-flex' } } as const;

/** The full-width hero carousel: labelled slides, one at a time, with a named tab each, pause and previous / next under them. */
export function HeroSlider({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const slides = section.items;
  const carousel = useCarousel(slides.length);
  const swipe = useSwipe(carousel.prev, carousel.next);
  const regionId = useId();
  if (slides.length === 0) return null;
  const total = slides.length;
  const productAt = new Map(section.products.map((product) => [paths.product(product.slug), product]));
  return (
    <Box
      component="section"
      aria-roledescription={t('ecommStore.hero.carousel')}
      aria-label={section.title || t('ecommStore.hero.label')}
      sx={{ mx: { xs: '-4px', md: 0 } }}
      {...carousel.bind}
    >
      <Box sx={{ overflow: 'hidden', background: T.heroGradient, borderRadius: { xs: `${T.radius.tile}px`, md: `${T.radius.hero}px` } }}>
        <Box
          id={regionId}
          aria-live={carousel.playing ? 'off' : 'polite'}
          {...swipe}
          sx={{ display: 'flex', transform: `translateX(-${carousel.index * 100}%)`, transition: 'transform 700ms cubic-bezier(.7,0,.2,1)', touchAction: 'pan-y pinch-zoom' }}
        >
          {slides.map((item, index) => (
            <Box
              key={item.id}
              role="group"
              aria-roledescription={t('ecommStore.hero.slide')}
              aria-label={t('ecommStore.hero.slideOf', { vars: { n: index + 1, total } })}
              inert={index !== carousel.index}
              sx={{ flex: '0 0 100%', minWidth: 0 }}
            >
              <SlideView item={item} product={productAt.get(item.link)} eager={index === 0} />
            </Box>
          ))}
        </Box>
      </Box>
      {total > 1 ? (
        <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: '10px', md: '8px' }, pt: '16px' }}>
          <CarouselTabs slides={slides} index={carousel.index} playing={carousel.playing} goTo={carousel.goTo} />
          {carousel.canAutoplay ? (
            <CircleButton aria-label={carousel.paused ? t('ecommStore.hero.play') : t('ecommStore.hero.pause')} onClick={carousel.togglePaused} sx={CONTROL_SX}>
              {carousel.paused ? <PlayArrowRoundedIcon /> : <PauseRoundedIcon />}
            </CircleButton>
          ) : null}
          <CircleButton aria-label={t('ecommStore.hero.previous')} aria-controls={regionId} onClick={carousel.prev} sx={ARROW_SX}>
            <ChevronLeftRoundedIcon />
          </CircleButton>
          <CircleButton aria-label={t('ecommStore.hero.next')} aria-controls={regionId} onClick={carousel.next} sx={ARROW_SX}>
            <ChevronRightRoundedIcon />
          </CircleButton>
        </Stack>
      ) : null}
    </Box>
  );
}
