import { Box } from '@mui/material';
import EventIcon from '@mui/icons-material/EventOutlined';
import { radii } from '@duncit/auth-tokens';
import { imageSourceUrl, isVideoUrl, podCoverHeight } from '@duncit/utils';
import WholePicture from '../../components/WholePicture';
import type { CardPod } from '../../utils/cardTypes';

interface Props {
  pod: CardPod;
  /** The 16:9 box's width in px. */
  width: number;
}

/** A pod's whole photo, small and 16:9; the event glyph when it has none (or only a
 * video). Decoration: the card around it says what it is. */
export default function PodThumb({ pod, width }: Readonly<Props>) {
  const url = pod.pod_images_and_videos?.[0]?.url;
  const image = url && !isVideoUrl(url) ? imageSourceUrl(url, width * 3) : null;
  return (
    <Box
      aria-hidden
      sx={{
        position: 'relative',
        width,
        height: podCoverHeight(width),
        flex: '0 0 auto',
        borderRadius: `${radii.xs}px`,
        overflow: 'hidden',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'action.hover',
        color: 'text.secondary',
      }}
    >
      {image ? (
        <WholePicture src={image} />
      ) : (
        <EventIcon />
      )}
    </Box>
  );
}
