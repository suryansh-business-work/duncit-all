import { useContext } from 'react';
import { Box } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { coverImageUrl, POD_COVER_RATIO, type StoredMedia } from '@duncit/utils';
import { PodDetailsAppearanceContext } from './appearance';

interface Props {
  pod: { pod_title?: string | null; pod_images_and_videos?: readonly StoredMedia[] | null };
}

/**
 * The pod's photo across the top of the member look, whole and in the 16:9 box
 * a pod cover is cut to. The console pages keep their layout, and a pod with no
 * photo gets no empty box. Native twin: `PodCoverBox` on ClubPodDetailsScreen.
 */
export default function PodCoverHero({ pod }: Readonly<Props>) {
  const member = useContext(PodDetailsAppearanceContext) === 'member';
  const cover = coverImageUrl(pod.pod_images_and_videos);
  if (!member || !cover) return null;
  return (
    <Box
      component="img"
      data-testid="pod-cover-hero"
      src={cover}
      alt={pod.pod_title ?? ''}
      sx={{
        display: 'block',
        width: '100%',
        aspectRatio: String(POD_COVER_RATIO),
        objectFit: 'contain',
        bgcolor: 'action.hover',
        borderRadius: `${radii.xs}px`,
      }}
    />
  );
}
