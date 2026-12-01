import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import type { RemovedComment } from '../comments.queries';
import { useDeleteComment, type DeleteTarget } from '../useDeleteComment';
import {
  ASSIGN_SOCIAL_COMMENT,
  REPLY_TO_SOCIAL_COMMENT,
  SET_SOCIAL_COMMENT_STATUS,
  SUGGEST_SOCIAL_REPLY,
  type InboxComment,
  type SocialInboxStatus,
} from '../queries';
import { askForDraft, runInboxAction } from './inboxActions';

/**
 * What a person does to one comment from the drawer. Each action says how it
 * went and hands the comment as the server now has it to `onChanged`; it
 * resolves true when it worked, so a dialog or the reply box knows to close
 * or clear. A suggestion resolves to the draft, or null.
 */
export function useInboxActions(comment: InboxComment | null, onChanged: (comment: InboxComment) => void) {
  const { t } = useTranslation();
  const commentId = comment?.id ?? '';
  // Only what changed comes back from a delete; the rest of the comment is as it was.
  const onDeleted = useCallback(
    (removed: RemovedComment) => {
      if (comment) onChanged({ ...comment, ...removed });
    },
    [comment, onChanged]
  );
  const { remove, deleting } = useDeleteComment(onDeleted);
  const [assignMut, assignState] = useMutation<{ assignSocialComment: InboxComment }>(ASSIGN_SOCIAL_COMMENT);
  const [statusMut, statusState] = useMutation<{ setSocialCommentStatus: InboxComment }>(SET_SOCIAL_COMMENT_STATUS);
  const [replyMut, replyState] = useMutation<{ replyToSocialComment: InboxComment }>(REPLY_TO_SOCIAL_COMMENT);
  const [suggestMut, suggestState] = useMutation<{ suggestSocialReply: { text: string; run_id: string } }>(SUGGEST_SOCIAL_REPLY);

  return {
    busy: assignState.loading || statusState.loading || replyState.loading || deleting,
    suggesting: suggestState.loading,
    assign: (userId: string | null) =>
      runInboxAction(
        async () => (await assignMut({ variables: { id: commentId, user_id: userId } })).data?.assignSocialComment,
        t('marketing.inbox.assigned'),
        onChanged
      ),
    setStatus: (status: SocialInboxStatus) =>
      runInboxAction(
        async () => (await statusMut({ variables: { id: commentId, status } })).data?.setSocialCommentStatus,
        t('marketing.inbox.statusSaved'),
        onChanged
      ),
    reply: (text: string, asWritten = false) =>
      runInboxAction(
        async () => (await replyMut({ variables: { id: commentId, text, ...(asWritten ? { allow_placeholders: true } : {}) } })).data?.replyToSocialComment,
        t('marketing.inbox.sent'),
        onChanged
      ),
    remove: (target: DeleteTarget) => remove(target),
    suggest: () => askForDraft(async () => (await suggestMut({ variables: { id: commentId } })).data?.suggestSocialReply.text, t('marketing.inbox.suggested')),
  };
}
