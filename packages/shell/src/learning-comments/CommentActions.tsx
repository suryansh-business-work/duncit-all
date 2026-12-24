import { Stack, Tooltip } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/EditOutlined';
import GavelIcon from '@mui/icons-material/GavelOutlined';
import ReplyIcon from '@mui/icons-material/ReplyOutlined';
import ShareIcon from '@mui/icons-material/ShareOutlined';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import CountLabel from './CountLabel';
import type { CommentsApi } from './commentsApi';
import type { LearningCommentItem } from './types';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_LOGGER } from '../learning-player/learning';

interface Props {
  comment: LearningCommentItem;
  api: Pick<CommentsApi, 'actions' | 'canModerate'>;
  onReply: () => void;
  onEdit: () => void;
  onModerate: () => void;
}

/** Like, reply and share for everyone; edit and delete for the author; remove for a moderator. */
export default function CommentActions({ comment, api, onReply, onEdit, onModerate }: Readonly<Props>) {
  const { t } = useTranslation();
  const { actions, canModerate } = api;
  const likeLabel = t(comment.liked_by_me ? 'learning.comments.unlike' : 'learning.comments.like');

  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap', ml: -1 }} data-testid={`comment-actions-${comment.id}`}>
      <Tooltip title={likeLabel}>
        <DuncitIconButton
          size="small"
          aria-label={likeLabel}
          aria-pressed={comment.liked_by_me}
          color={comment.liked_by_me ? 'primary' : 'default'}
          onClick={() => fireAndForget(actions.like(comment), LEARNING_LOGGER, 'LearningComments', 'like')}
        >
          {comment.liked_by_me ? <ThumbUpIcon fontSize="small" /> : <ThumbUpOutlinedIcon fontSize="small" />}
        </DuncitIconButton>
      </Tooltip>
      <CountLabel count={comment.like_count} spoken={t('learning.comments.likeCount', { count: comment.like_count })} />
      <DuncitButton size="small" variant="text" startIcon={<ReplyIcon fontSize="small" />} onClick={onReply}>
        {t('learning.comments.reply')}
      </DuncitButton>
      <Tooltip title={t('learning.comments.share')}>
        <DuncitIconButton size="small" aria-label={t('learning.comments.share')} onClick={() => fireAndForget(actions.share(comment), LEARNING_LOGGER, 'LearningComments', 'share')}>
          <ShareIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
      <CountLabel count={comment.share_count} spoken={t('learning.comments.shareCount', { count: comment.share_count })} />
      {comment.mine && (
        <>
          <Tooltip title={t('learning.comments.edit')}>
            <DuncitIconButton size="small" aria-label={t('learning.comments.edit')} onClick={onEdit}>
              <EditIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
          <Tooltip title={t('learning.comments.delete')}>
            <DuncitIconButton size="small" aria-label={t('learning.comments.delete')} onClick={() => fireAndForget(actions.removeMine(comment), LEARNING_LOGGER, 'LearningComments', 'removeMine')}>
              <DeleteIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        </>
      )}
      {canModerate && !comment.mine && (
        <Tooltip title={t('learning.comments.remove')}>
          <DuncitIconButton size="small" aria-label={t('learning.comments.remove')} onClick={onModerate}>
            <GavelIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
      )}
    </Stack>
  );
}
