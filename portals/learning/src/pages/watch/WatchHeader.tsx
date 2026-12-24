import { Stack, Typography } from '@mui/material';
import { LearningEngagementBar } from '@duncit/shell';
import VideoCounts from '../../components/VideoCounts';
import type { StaffLearning } from '../../lib/queries';

export interface WatchHeaderProps {
  video: StaffLearning;
  /** The console's name, said above the title with the playlist. */
  portalLabel: string;
  /** The video's own address, for sharing. */
  videoUrl: string;
}

/**
 * Under the player: the title, where the video is filed, its views, likes and
 * comments, the description, and the like / save / share / download bar.
 */
export default function WatchHeader({ video, portalLabel, videoUrl }: Readonly<WatchHeaderProps>) {
  const where = [portalLabel, video.playlist].filter(Boolean).join(' · ');
  return (
    <Stack spacing={1.5} component="section" aria-labelledby="watch-title">
      <Stack spacing={0.5}>
        {where && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {where}
          </Typography>
        )}
        <Typography id="watch-title" variant="h5" component="h1">
          {video.title}
        </Typography>
        <VideoCounts views={video.view_count} likes={video.like_count} comments={video.comment_count} size="medium" />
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
