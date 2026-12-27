import { useId } from 'react';
import { Box, Stack } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';

import { CircleButton } from '../../../../components/CircleButton';
import { useStoreT } from '../../../../i18n';
import { useSwipe } from '../../../../lib/useSwipe';
import { FULL_BLEED_SX, GUTTER, PAGE_WIDTH } from '../../../../theme/layout';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import type { SectionProps } from '../types';
import { CarouselDots } from './CarouselDots';
import { SlideView } from './SlideView';
import { useCarousel } from './useCarousel';

const CONTROL_SX = { width: 48, height: 48 } as const;

/** Every control in one white pill: under the words from a tablet up, along the bottom on a phone. */
const CONTROLS_SX = {
  position: 'absolute',
  left: { xs: GUTTER.xs, md: `max(${GUTTER.md}, calc(${PAGE_WIDTH} / 2 - ${T.contentMax / 2}px + ${GUTTER.md}))` },
  right: { xs: GUTTER.xs, sm: 'auto' },
  bottom: { xs: '16px', md: '28px' },
  alignItems: 'center',
  gap: '4px',
  p: '6px',
  pl: '22px',
  borderRadius: `${T.radius.pill}px`,
  bgcolor: T.surface,
  color: T.ink,
} as const;

/** The full-width hero carousel: labelled slides, one at a time, with bars, pause and previous / next. */
export function HeroSlider({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const slides = section.items;
  const carousel = useCarousel(slides.length);
  const swipe = useSwipe(carousel.prev, carousel.next);
  const regionId = useId();
  if (slides.length === 0) return null;
  const total = slides.length;
  return (
    <Box
      component="section"
      aria-roledescription={t('ecommStore.hero.carousel')}
      aria-label={section.title || t('ecommStore.hero.label')}
      sx={{ ...FULL_BLEED_SX, position: 'relative', overflow: 'hidden', background: T.heroGradient }}
      {...carousel.bind}
    >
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
            <SlideView item={item} eager={index === 0} />
          </Box>
        ))}
      </Box>
      {total > 1 ? (
        <Stack direction="row" sx={CONTROLS_SX}>
          <CarouselDots slides={slides} index={carousel.index} goTo={carousel.goTo} />
          <Box sx={{ flexGrow: 1, width: '6px' }} />
          {carousel.canAutoplay ? (
            <CircleButton aria-label={carousel.paused ? t('ecommStore.hero.play') : t('ecommStore.hero.pause')} onClick={carousel.togglePaused} sx={CONTROL_SX}>
              {carousel.paused ? <PlayArrowRoundedIcon /> : <PauseRoundedIcon />}
            </CircleButton>
          ) : null}
          <CircleButton aria-label={t('ecommStore.hero.previous')} aria-controls={regionId} onClick={carousel.prev} sx={CONTROL_SX}>
            <ChevronLeftRoundedIcon />
          </CircleButton>
          <CircleButton aria-label={t('ecommStore.hero.next')} aria-controls={regionId} onClick={carousel.next} sx={CONTROL_SX}>
            <ChevronRightRoundedIcon />
          </CircleButton>
        </Stack>
      ) : null}
    </Box>
  );
}
