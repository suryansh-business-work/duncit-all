import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import ChatBubbleOutlinedIcon from '@mui/icons-material/ChatBubbleOutlined';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useTranslation } from '@duncit/shell';
import { formatCompact } from '../lib/format';

export interface VideoCountsValue {
  views: number;
  likes: number;
  comments: number;
}

export interface VideoCountsProps extends Pick<VideoCountsValue, 'views'>, Partial<Pick<VideoCountsValue, 'likes' | 'comments'>> {
  /** Where it sits: the watch page header is a little bigger than a card. */
  size?: 'small' | 'medium';
}

/** One figure with its icon; the icon is decorative, the whole figure is named for screen readers. */
function Figure({ icon, text, label }: Readonly<{ icon: ReactNode; text: string; label: string }>) {
  return (
    <Stack component="li" direction="row" spacing={0.5} aria-label={label} sx={{ alignItems: 'center', color: 'text.secondary' }}>
      {icon}
      <Typography variant="caption" aria-hidden="true">
        {text}
      </Typography>
    </Stack>
  );
}

/**
 * How many times a video was watched, liked and commented on, in the reader's
 * short form (1.2K) with the exact number in the screen-reader name. A figure
 * that is shown elsewhere on the page is left out.
 */
export default function VideoCounts({ views, likes, comments, size = 'small' }: Readonly<VideoCountsProps>) {
  const { t } = useTranslation();
  const icon = { fontSize: size, 'aria-hidden': true } as const;
  return (
    <Stack component="ul" direction="row" spacing={1.5} aria-label={t('learning.counts.label')} sx={{ m: 0, p: 0, listStyle: 'none', flexWrap: 'wrap' }} data-testid="video-counts">
      <Figure icon={<VisibilityOutlinedIcon {...icon} />} text={formatCompact(views)} label={t('learning.counts.views', { count: views })} />
      {likes !== undefined && <Figure icon={<ThumbUpOutlinedIcon {...icon} />} text={formatCompact(likes)} label={t('learning.counts.likes', { count: likes })} />}
      {comments !== undefined && <Figure icon={<ChatBubbleOutlinedIcon {...icon} />} text={formatCompact(comments)} label={t('learning.counts.comments', { count: comments })} />}
    </Stack>
  );
}
