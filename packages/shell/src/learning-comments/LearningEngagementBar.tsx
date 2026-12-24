import { Stack } from '@mui/material';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import ChatBubbleOutlinedIcon from '@mui/icons-material/ChatBubbleOutlined';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import ShareIcon from '@mui/icons-material/ShareOutlined';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import CommentCountBadge from './CommentCountBadge';
import { useLearningEngagement, type LearningEngagementSource } from './useLearningEngagement';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_LOGGER } from '../learning-player/learning';

export type { LearningEngagementSource };

export interface LearningEngagementBarProps {
  video: LearningEngagementSource;
  /** The link Share copies; the watch page of the video when left out. */
  shareUrl?: string;
  /** Present when the comments sit further down the page: adds a Comments button that goes there. */
  onOpenComments?: () => void;
}

/** Like, save, share and download under the player, each with its count, and the live comment count (a button to the comments when the page asks for it). */
export default function LearningEngagementBar({ video, shareUrl, onOpenComments }: Readonly<LearningEngagementBarProps>) {
  const { t } = useTranslation();
  const { view, like, save, share, download } = useLearningEngagement(video, shareUrl);
  const commentsLabel = t('learning.engagement.commentCount', { count: video.comment_count });

  return (
    <Stack direction="row" spacing={1} useFlexGap role="group" aria-label={t('learning.engagement.label')} sx={{ flexWrap: 'wrap' }} data-testid="learning-engagement">
      <DuncitButton
        size="small"
        variant={view.liked ? 'contained' : 'outlined'}
        aria-pressed={view.liked}
        startIcon={view.liked ? <ThumbUpIcon /> : <ThumbUpOutlinedIcon />}
        onClick={() => fireAndForget(like(), LEARNING_LOGGER, 'LearningEngagementBar', 'like')}
      >
        {t(view.liked ? 'learning.engagement.liked' : 'learning.engagement.like')} {view.likes}
      </DuncitButton>
      {onOpenComments ? (
        <DuncitButton size="small" variant="outlined" aria-label={commentsLabel} startIcon={<ChatBubbleOutlinedIcon />} onClick={onOpenComments}>
          {t('learning.engagement.comments')} {video.comment_count}
        </DuncitButton>
      ) : (
        <CommentCountBadge count={video.comment_count} label={commentsLabel} />
      )}
      <DuncitButton
        size="small"
        variant={view.saved ? 'contained' : 'outlined'}
        aria-pressed={view.saved}
        startIcon={view.saved ? <BookmarkIcon /> : <BookmarkBorderIcon />}
        onClick={() => fireAndForget(save(), LEARNING_LOGGER, 'LearningEngagementBar', 'save')}
      >
        {t(view.saved ? 'learning.engagement.saved' : 'learning.engagement.save')} {view.saves}
      </DuncitButton>
      <DuncitButton size="small" variant="outlined" startIcon={<ShareIcon />} onClick={() => fireAndForget(share(), LEARNING_LOGGER, 'LearningEngagementBar', 'share')}>
        {t('learning.engagement.share')} {view.shares}
      </DuncitButton>
      <DuncitButton size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => fireAndForget(download(), LEARNING_LOGGER, 'LearningEngagementBar', 'download')}>
        {t('learning.engagement.download')} {view.downloads}
      </DuncitButton>
    </Stack>
  );
}
