import { Box } from '@mui/material';
import CommentBody from './CommentBody';
import CommentReplies from './CommentReplies';
import type { CommentsApi } from './commentsApi';
import { MAX_COMMENT_DEPTH, type LearningCommentItem } from './types';

interface Props {
  comment: LearningCommentItem;
  api: CommentsApi;
}

/** Brings a linked comment into view the moment it is on screen. */
const scrollIntoView = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'center' });

/** One entry of a list: the comment, then its replies (a reply to a reply has none). */
export default function CommentItem({ comment, api }: Readonly<Props>) {
  const highlighted = api.focused === comment.id;
  return (
    <Box component="li" id={`comment-${comment.id}`} ref={highlighted ? scrollIntoView : undefined} aria-current={highlighted ? 'true' : undefined}>
      <CommentBody comment={comment} api={api} highlighted={highlighted} />
      {comment.depth < MAX_COMMENT_DEPTH && (
        <CommentReplies comment={comment} api={api} renderComment={(reply) => <CommentItem key={reply.id} comment={reply} api={api} />} />
      )}
    </Box>
  );
}
