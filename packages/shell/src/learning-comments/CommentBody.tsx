import { useState } from 'react';
import { Avatar, Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import { CommentForm } from './comment-form';
import CommentActions from './CommentActions';
import RemoveCommentDialog from './RemoveCommentDialog';
import { initialOf, replyDraft } from './commentLogic';
import type { CommentsApi } from './commentsApi';
import { SCREEN_READER_ONLY } from './screenReaderOnly';
import type { LearningCommentItem } from './types';
import { useCommentTime } from './useCommentTime';

interface Props {
  comment: LearningCommentItem;
  api: CommentsApi;
  highlighted: boolean;
}

/** One comment: who and when, the words (or the removed notice), its actions, and the boxes to reply or edit. */
export default function CommentBody({ comment, api, highlighted }: Readonly<Props>) {
  const { t } = useTranslation();
  const timeOf = useCommentTime();
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [moderating, setModerating] = useState(false);
  const when = timeOf(comment.created_at);
  const name = comment.mine ? `${comment.author_name} (${t('learning.comments.you')})` : comment.author_name;
  const avatarSize = comment.depth === 0 ? 5 : 4;

  return (
    <Stack direction="row" spacing={1.5} sx={{ p: 1, borderRadius: 1, bgcolor: highlighted ? 'action.selected' : undefined }}>
      <Avatar
        src={comment.author_avatar ?? undefined}
        alt=""
        sx={{ width: (theme) => theme.spacing(avatarSize), height: (theme) => theme.spacing(avatarSize), typography: 'body2' }}
      >
        {initialOf(comment.author_name)}
      </Avatar>
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" component="span">
            {name}
          </Typography>
          {highlighted && (
            <Box component="span" sx={SCREEN_READER_ONLY}>
              {t('learning.comments.linked')}
            </Box>
          )}
          <Typography variant="caption" component="time" dateTime={comment.created_at} title={when.title} sx={{ color: 'text.secondary' }}>
            {when.label}
          </Typography>
          {comment.edited && !comment.removed && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              ({t('learning.comments.edited')})
            </Typography>
          )}
        </Stack>
        {comment.removed && (
          <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
            {t('learning.comments.removedNotice')}
          </Typography>
        )}
        {!comment.removed && !editing && (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {comment.text}
          </Typography>
        )}
        {editing && (
          <CommentForm
            label={t('learning.comments.editLabel')}
            submitLabel={t('learning.comments.saveEdit')}
            initialText={comment.text}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the box the person just opened (WCAG 2.4.3)
            autoFocus
            onSubmit={async (text) => {
              const saved = await api.actions.edit(comment, text);
              if (saved) setEditing(false);
              return saved;
            }}
            onCancel={() => setEditing(false)}
          />
        )}
        {!comment.removed && !editing && (
          <CommentActions comment={comment} api={api} onReply={() => setReplying(true)} onEdit={() => setEditing(true)} onModerate={() => setModerating(true)} />
        )}
        {replying && (
          <Box>
            <CommentForm
              label={t('learning.comments.replying', { vars: { name: comment.author_name } })}
              submitLabel={t('learning.comments.sendReply')}
              initialText={replyDraft(comment)}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the box the person just opened (WCAG 2.4.3)
              autoFocus
              onSubmit={async (text) => {
                const posted = await api.actions.post(text, comment.id);
                if (posted) setReplying(false);
                return posted;
              }}
              onCancel={() => setReplying(false)}
            />
          </Box>
        )}
      </Stack>
      <RemoveCommentDialog
        open={moderating}
        onClose={() => setModerating(false)}
        onRemove={(reason) => api.actions.moderate(comment, reason)}
      />
    </Stack>
  );
}
