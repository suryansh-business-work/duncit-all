import { useEffect, useId, type ReactNode } from 'react';
import { Alert, Box, LinearProgress, Stack } from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import type { CommentsApi } from './commentsApi';
import { commentsOf } from './thread';
import type { LearningCommentItem } from './types';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_LOGGER } from '../learning-player/learning';

interface Props {
  comment: LearningCommentItem;
  api: CommentsApi;
  /** Draws one reply; the item passes itself, so this file never imports it. */
  renderComment: (reply: LearningCommentItem) => ReactNode;
}

/** "View N replies" under a comment, the replies once opened, and "Show more replies" while there are more. */
export default function CommentReplies({ comment, api, renderComment }: Readonly<Props>) {
  const { t } = useTranslation();
  const listId = useId();
  const { thread, retry, loadMore, toggleReplies } = api;
  const open = thread.open[comment.id] === true;
  const branch = thread.branches[comment.id];

  useEffect(() => {
    if (open && !branch) fireAndForget(retry(comment.id), LEARNING_LOGGER, 'LearningComments', 'retry');
  }, [open, branch, retry, comment.id]);

  if (comment.reply_count === 0) return null;
  let toggleLabel = t('learning.comments.viewReply');
  if (open) toggleLabel = t('learning.comments.hideReplies');
  else if (comment.reply_count > 1) toggleLabel = t('learning.comments.viewReplies', { vars: { count: comment.reply_count } });

  return (
    <Stack spacing={0.5} sx={{ ml: { xs: 2, sm: 6 } }}>
      <Box>
        <DuncitButton
          size="small"
          variant="text"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          startIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          onClick={() => toggleReplies(comment.id)}
        >
          {toggleLabel}
        </DuncitButton>
      </Box>
      {open && (
        <Box id={listId}>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {commentsOf(thread, comment.id).map(renderComment)}
          </Box>
          {branch?.status === 'loading' && <LinearProgress role="status" aria-label={t('learning.comments.loading')} />}
          {(branch?.status === 'error' || branch?.more === 'error') && (
            <Alert
              severity="error"
              action={
                <DuncitButton size="small" color="inherit" onClick={() => (branch.status === 'error' ? fireAndForget(retry(comment.id), LEARNING_LOGGER, 'LearningComments', 'retry') : loadMore(comment.id))}>
                  {t('learning.comments.retry')}
                </DuncitButton>
              }
            >
              {t('learning.comments.loadFailed')}
            </Alert>
          )}
          {branch?.hasMore && branch.more !== 'error' && (
            <DuncitButton size="small" variant="text" loading={branch.more === 'loading'} onClick={() => loadMore(comment.id)}>
              {t('learning.comments.loadMoreReplies')}
            </DuncitButton>
          )}
        </Box>
      )}
    </Stack>
  );
}
