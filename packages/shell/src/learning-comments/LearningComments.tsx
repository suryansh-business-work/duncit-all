import { useId, useState } from 'react';
import { Alert, Box, LinearProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import { CommentForm } from './comment-form';
import CommentCountBadge from './CommentCountBadge';
import CommentItem from './CommentItem';
import type { CommentsApi } from './commentsApi';
import { SCREEN_READER_ONLY } from './screenReaderOnly';
import { commentsOf } from './thread';
import { TOP_LEVEL, type LearningCommentSort } from './types';
import { useCommentActions } from './useCommentActions';
import { useCommentThread } from './useCommentThread';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_LOGGER } from '../learning-player/learning';

export interface LearningCommentsProps {
  tutorialId: string;
  /** Show "Remove" on other people's comments (LEARNING_MANAGER, SUPER_ADMIN, Support). The server decides either way. */
  canModerate?: boolean;
  /** A shared link's `?c=`: found, opened, highlighted and scrolled to. */
  highlightCommentId?: string;
  /** The video's live `comment_count` (replies included). Left out, the header counts the top-level comments it has read. */
  commentCount?: number;
}

const SORTS = [
  { value: 'TOP', label: 'learning.comments.sortTop' },
  { value: 'NEWEST', label: 'learning.comments.sortNewest' },
  { value: 'OLDEST', label: 'learning.comments.sortOldest' },
] as const satisfies readonly { value: LearningCommentSort; label: string }[];

/**
 * The thread under a Learning: write a comment, sort, like, share, reply to a
 * comment or to a reply (replies load as they are opened), edit or delete your
 * own, and, for a moderator, remove another's with a reason.
 */
export default function LearningComments({ tutorialId, canModerate = false, highlightCommentId, commentCount }: Readonly<LearningCommentsProps>) {
  const { t } = useTranslation();
  const headingId = useId();
  const [sort, setSort] = useState<LearningCommentSort>('TOP');
  const { thread, dispatch, focused, loadMore, retry, toggleReplies } = useCommentThread(tutorialId, sort, highlightCommentId);
  const { announcement, ...actions } = useCommentActions({ tutorialId, sort, dispatch });
  const api: CommentsApi = { thread, canModerate, focused, loadMore, retry, toggleReplies, actions };
  const top = thread.branches[TOP_LEVEL];
  const shownCount = commentCount ?? (top?.status === 'ready' ? top.total : undefined);

  let list = <LinearProgress role="status" aria-label={t('learning.comments.loading')} />;
  if (top?.status === 'error') {
    list = (
      <Alert severity="error" action={<DuncitButton size="small" color="inherit" onClick={() => fireAndForget(retry(TOP_LEVEL), LEARNING_LOGGER, 'LearningComments', 'retry')}>{t('learning.comments.retry')}</DuncitButton>}>
        {t('learning.comments.loadFailed')}
      </Alert>
    );
  } else if (top?.status === 'ready' && top.ids.length === 0) {
    list = <Typography sx={{ color: 'text.secondary' }}>{t('learning.comments.empty')}</Typography>;
  } else if (top?.status === 'ready') {
    list = (
      <>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {commentsOf(thread, TOP_LEVEL).map((comment) => (
            <CommentItem key={comment.id} comment={comment} api={api} />
          ))}
        </Box>
        {top.more === 'error' && <Alert severity="error">{t('learning.comments.loadFailed')}</Alert>}
        {top.hasMore && (
          <DuncitButton variant="outlined" loading={top.more === 'loading'} onClick={() => loadMore(TOP_LEVEL)} sx={{ alignSelf: 'flex-start' }}>
            {t('learning.comments.loadMore')}
          </DuncitButton>
        )}
      </>
    );
  }

  return (
    <Box component="section" aria-labelledby={headingId} data-testid="learning-comments">
      <Stack spacing={2}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography id={headingId} variant="h6" component="h2">
              {t('learning.comments.title')}
            </Typography>
            {shownCount !== undefined && <CommentCountBadge count={shownCount} label={t('learning.comments.count', { count: shownCount })} />}
          </Stack>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={sort}
            aria-label={t('learning.comments.sortLabel')}
            onChange={(_, next: LearningCommentSort | null) => {
              if (next) setSort(next);
            }}
          >
            {SORTS.map((option) => (
              <ToggleButton key={option.value} value={option.value}>
                {t(option.label)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>
        <CommentForm
          label={t('learning.comments.composerLabel')}
          placeholder={t('learning.comments.composerPlaceholder')}
          submitLabel={t('learning.comments.post')}
          onSubmit={(text) => actions.post(text, null)}
        />
        <Box role="status" aria-live="polite" sx={SCREEN_READER_ONLY}>
          {announcement}
        </Box>
        {list}
      </Stack>
    </Box>
  );
}
