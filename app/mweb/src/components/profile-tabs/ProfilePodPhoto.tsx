import { Box } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import PodCardMedia from '../../pages/home-page/PodCardMedia';
import type { ProfilePod } from './profilePodText';

/** A pod's cover in the box the caller sizes: photo, silent video or a glyph. */
export default function ProfilePodPhoto({
  pod,
  width,
}: Readonly<{ pod: ProfilePod; width: number | string }>) {
  const first = pod.pod_images_and_videos?.[0];
  const media = first ? { url: first.url, type: first.type ?? '' } : null;
  return (
    <Box
      sx={{
        position: 'relative',
        flex: '0 0 auto',
        width,
        aspectRatio: '16 / 9',
        borderRadius: `${radii.xs}px`,
        overflow: 'hidden',
        bgcolor: 'action.hover',
      }}
    >
      <PodCardMedia media={media} title={pod.pod_title} />
    </Box>
  );
}
