import { Stack, Typography } from '@mui/material';
import { LearningEngagementBar } from '@duncit/shell';
import EditVideoButton from '../../components/EditVideoButton';
import VideoCounts from '../../components/VideoCounts';
import type { StaffLearning } from '../../lib/queries';

export interface WatchHeaderProps {
  video: StaffLearning;
  /** The console's name, said above the title with the playlist. */
  portalLabel: string;
  /** The video's own address, for sharing. */
  videoUrl: string;
  /** Managers get Edit beside the title. */
  editable?: boolean;
  /** The recording Edit opens, when the words shown are not the video's own. */
  editId?: string;
}

/**
 * Under the player: the title, where the video is filed, its views, the like /
 * comment / save / share / download bar (which carries those counts) and the
 * description.
 */
export default function WatchHeader({ video, portalLabel, videoUrl, editable = false, editId }: Readonly<WatchHeaderProps>) {
  const where = [portalLabel, video.playlist].filter(Boolean).join(' · ');
  return (
    <Stack spacing={1.5} component="section" aria-labelledby="watch-title">
      <Stack spacing={0.5}>
        {where && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {where}
          </Typography>
        )}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Typography id="watch-title" variant="h5" component="h1">
            {video.title}
          </Typography>
          {editable && <EditVideoButton tutorialId={editId ?? video.id} title={video.title} />}
        </Stack>
        <VideoCounts views={video.view_count} size="medium" />
      </Stack>
      <LearningEngagementBar video={video} shareUrl={videoUrl} />
      {video.description && (
        <Typography variant="body2" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }}>
          {video.description}
        </Typography>
      )}
    </Stack>
  );
}
