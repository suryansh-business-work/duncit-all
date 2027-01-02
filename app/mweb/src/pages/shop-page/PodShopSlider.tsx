import { gql } from '@apollo/client';
import { MEDIA_SCRIM } from '@duncit/utils';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { useEffect, useState } from 'react';
import Slider from 'react-slick';
import { logs } from '@duncit/logs';
import 'slick-carousel/slick/slick.css';
import 'slick-carousel/slick/slick-theme.css';
import { Box, Stack, Typography, useMediaQuery } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import VideoMedia from '../../components/media/VideoMedia';
import SlideshowToggle from '../pod-details-page/SlideshowToggle';
import { NextArrow, PrevArrow } from './SliderArrows';

export const POD_SHOP_SLIDER = gql`
  query PodShopSlider {
    branding {
      pod_shop_slider {
        url
        type
        order
        heading
        subheading
        cta_label
        cta_url
      }
    }
  }
`;

interface SliderMedia {
  url: string;
  type: string;
  order: number;
  heading?: string | null;
  subheading?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
}

const SLIDE_HEIGHT = 300;

/** Thin dots, the current one drawn long. */
const DOTS_SX = {
  '.slick-dots': { bottom: 12, lineHeight: 0 },
  '.slick-dots li, .slick-dots li button': { width: 6, height: 6, p: 0 },
  '.slick-dots li': { mx: '3px' },
  '.slick-dots li button:before': {
    content: '""',
    width: 6,
    height: 6,
    borderRadius: 999,
    bgcolor: 'common.white',
    opacity: 0.5,
  },
  '.slick-dots li.slick-active, .slick-dots li.slick-active button, .slick-dots li.slick-active button:before': {
    width: 20,
  },
  '.slick-dots li.slick-active button:before': { opacity: 1 },
} as const;

/** Overlay copy + CTA for a slide; hoisted so it isn't redefined each render. */
function SlideOverlay({ media, onCta }: Readonly<{ media: SliderMedia; onCta: (url: string) => void }>) {
  if (!media.heading && !media.subheading && !media.cta_label) return null;
  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'flex-start',
        px: `${spacing.screen}px`,
        pb: 3.75,
        background: `linear-gradient(180deg, ${MEDIA_SCRIM.clear} 30%, ${MEDIA_SCRIM.text})`,
      }}
    >
      {media.heading ? (
        <Typography
          component="h2"
          sx={{ color: 'common.white', fontSize: 34, lineHeight: '38px', fontWeight: 700, maxWidth: 280 }}
        >
          {media.heading}
        </Typography>
      ) : null}
      {media.subheading ? (
        <Typography sx={{ color: 'common.white', fontSize: 15, mt: 0.75 }}>{media.subheading}</Typography>
      ) : null}
      {media.cta_label ? (
        <DuncitButton
          onClick={() => onCta(media.cta_url ?? '')}
          sx={{
            mt: 1.75,
            borderRadius: 999,
            px: 2.75,
            py: 1.375,
            fontWeight: 700,
            textTransform: 'none',
            bgcolor: 'common.white',
            color: 'grey.900',
            '&:hover': { bgcolor: 'grey.100' },
          }}
        >
          {media.cta_label}
        </DuncitButton>
      ) : null}
    </Box>
  );
}

/** The Pod Shop hero (image/video + admin overlay copy/CTA), edge to edge —
 * admin-managed from the products portal. Hidden until media is configured.
 * mWeb twin of the mobile PodShopSlider. */
export default function PodShopSlider() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data, error } = useQuery<any>(POD_SHOP_SLIDER, { fetchPolicy: 'cache-and-network' });
  // A failed slider stays hidden (it is decoration) but is never swallowed.
  useEffect(() => {
    if (error) logs.mWeb.error('PodShopSlider', 'load', { error });
  }, [error]);
  const media = [...(data?.branding?.pod_shop_slider ?? [])] as SliderMedia[];
  media.sort((a, b) => a.order - b.order);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [pausedByUser, setPausedByUser] = useState<boolean | null>(null);
  const playing = media.length > 1 && !(pausedByUser ?? reduceMotion);

  const onCta = (url: string) => {
    const target = url.trim();
    if (!target) return;
    if (target.startsWith('http')) {
      globalThis.open(target, '_blank', 'noopener');
    } else {
      navigate(target);
    }
  };

  if (media.length === 0) return null;
  return (
    <Box data-testid="pod-shop-slider" sx={{ position: 'relative', overflow: 'hidden', ...DOTS_SX }}>
      <Slider
        dots={media.length > 1}
        arrows={media.length > 1}
        prevArrow={<PrevArrow />}
        nextArrow={<NextArrow />}
        infinite={media.length > 1}
        autoplay={playing}
        autoplaySpeed={4500}
        slidesToShow={1}
        slidesToScroll={1}
      >
        {media.map((m) => (
          <Stack key={m.url} sx={{ position: 'relative' }}>
            {m.type === 'VIDEO' ? (
              <VideoMedia src={m.url} height={SLIDE_HEIGHT} />
            ) : (
              <Box
                component="img"
                src={m.url}
                alt={m.heading || t('mweb.shop.title')}
                sx={{ width: '100%', height: SLIDE_HEIGHT, objectFit: 'cover', display: 'block' }}
              />
            )}
            <SlideOverlay media={m} onCta={onCta} />
          </Stack>
        ))}
      </Slider>
      {media.length > 1 && (
        <SlideshowToggle corner="topRight" playing={playing} onToggle={() => setPausedByUser(playing)} />
      )}
    </Box>
  );
}
