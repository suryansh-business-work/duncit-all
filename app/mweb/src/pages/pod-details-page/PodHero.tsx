import { useState } from 'react';
import Slider from 'react-slick';
import 'slick-carousel/slick/slick.css';
import 'slick-carousel/slick/slick-theme.css';
import { Box, useMediaQuery } from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import { radii } from '@duncit/auth-tokens';
import { isVideoMedia, POD_HERO_MAX_HEIGHT } from '@duncit/utils';
import HeroOverlayActions from './HeroOverlayActions';
import { NextArrow, PrevArrow, SlideCounter } from './HeroCarouselControls';
import SlideshowToggle from './SlideshowToggle';
import VideoMedia from '../../components/media/VideoMedia';
import WholePicture from '../../components/WholePicture';

/** One 16:9 shape for the photo, the video and the empty placeholder. */
const HERO_SHAPE = { width: '100%', aspectRatio: '16 / 9', maxHeight: POD_HERO_MAX_HEIGHT } as const;

/** Edge to edge, with 24px corners at its foot. */
const heroFrame = {
  position: 'relative' as const,
  borderRadius: `0 0 ${radii.xs}px ${radii.xs}px`,
  overflow: 'hidden',
  bgcolor: 'action.hover',
};

interface Props {
  media: { url: string; type: string }[];
  title: string;
  saved: boolean;
  saveLoading?: boolean;
  onBack: () => void;
  onToggleSave: () => void;
  onShare: () => void;
}

/**
 * The pod's cover media edge to edge with the controls over it: a carousel of
 * its photos and clips, or a quiet placeholder when it has none. The title
 * is not repeated over the photo — it leads the overview right below.
 */
export default function PodHero({
  media,
  title,
  saved,
  saveLoading,
  onBack,
  onToggleSave,
  onShare,
}: Readonly<Props>) {
  const [currentSlide, setCurrentSlide] = useState(0);
  // Starts still for anyone who asked their OS for less motion; the toggle wins after that.
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [pausedByUser, setPausedByUser] = useState<boolean | null>(null);
  const playing = media.length > 1 && !(pausedByUser ?? reduceMotion);
  const topBar = (
    <HeroOverlayActions
      onBack={onBack}
      saved={saved}
      saveLoading={saveLoading}
      onToggleSave={onToggleSave}
      onShare={onShare}
    />
  );

  if (media.length === 0) {
    return (
      <Box data-testid="pod-hero" sx={heroFrame}>
        {topBar}
        <Box data-testid="pod-hero-placeholder" sx={{ ...HERO_SHAPE, display: 'grid', placeItems: 'center' }}>
          <EventIcon sx={{ fontSize: 64, color: 'text.secondary' }} />
        </Box>
      </Box>
    );
  }

  return (
    <Box data-testid="pod-hero" sx={heroFrame}>
      {topBar}
      <Slider
        dots={false}
        arrows={media.length > 1}
        prevArrow={<PrevArrow testId="pod-hero-prev" />}
        nextArrow={<NextArrow testId="pod-hero-next" />}
        infinite={media.length > 1}
        autoplay={playing}
        autoplaySpeed={4500}
        afterChange={setCurrentSlide}
        slidesToShow={1}
        slidesToScroll={1}
      >
        {media.map((m, i) =>
          isVideoMedia(m) ? (
            <Box key={m.url} sx={HERO_SHAPE}>
              <VideoMedia src={m.url} height="100%" testId={`detail-hero-video-${i}`} />
            </Box>
          ) : (
            <Box key={m.url} sx={{ ...HERO_SHAPE, position: 'relative', overflow: 'hidden' }}>
              <WholePicture src={m.url} alt={title} testId={`detail-hero-image-${i}`} />
            </Box>
          )
        )}
      </Slider>
      {media.length > 1 && <SlideCounter index={currentSlide} total={media.length} />}
      {media.length > 1 && <SlideshowToggle playing={playing} onToggle={() => setPausedByUser(playing)} />}
    </Box>
  );
}
