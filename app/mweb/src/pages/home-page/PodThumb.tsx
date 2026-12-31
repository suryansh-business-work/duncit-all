import { Box } from '@mui/material';
import EventIcon from '@mui/icons-material/EventOutlined';
import { imageSourceUrl, isVideoUrl } from '@duncit/utils';
import type { CardPod } from '../../utils/cardTypes';

interface Props {
  pod: CardPod;
  /** The square's side, and its corner, in px. */
  size: number;
  radius: number;
}

/** A pod's photo as a small square; the event glyph when it has none (or only a
 * video). Decoration: the card around it says what it is. */
export default function PodThumb({ pod, size, radius }: Readonly<Props>) {
  const url = pod.pod_images_and_videos?.[0]?.url;
  const image = url && !isVideoUrl(url) ? imageSourceUrl(url, size * 3) : null;
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flex: '0 0 auto',
        borderRadius: `${radius}px`,
        overflow: 'hidden',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'action.hover',
        color: 'text.secondary',
      }}
    >
      {image ? (
        <Box
          component="img"
          src={image}
          alt=""
          loading="lazy"
          decoding="async"
          sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        <EventIcon />
      )}
    </Box>
  );
}
