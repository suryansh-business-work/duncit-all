import { useCallback, useState, type Dispatch } from 'react';
import type { DocumentNode } from 'graphql';
import { useApolloClient } from '@apollo/client/react';
import { useConfirm, notifyError, notifySuccess } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from '../learning-player/learning';
import { asRemoved, commentShareLink, withLikeFlipped } from './commentLogic';
import {
  ADD_LEARNING_COMMENT,
  DELETE_MY_LEARNING_COMMENT,
  EDIT_LEARNING_COMMENT,
  RECORD_LEARNING_COMMENT_SHARE,
  REMOVE_LEARNING_COMMENT,
  TOGGLE_LEARNING_COMMENT_LIKE,
} from './queries';
import type { ThreadAction } from './thread';
import type {
  AddLearningCommentData,
  EditLearningCommentData,
  LearningCommentItem,
  LearningCommentSort,
  RecordCommentShareData,
  ToggleCommentLikeData,
} from './types';

interface Options {
  tutorialId: string;
  sort: LearningCommentSort;
  dispatch: Dispatch<ThreadAction>;
}

/**
 * Everything a person does to a comment. A like shows at once and is put back
 * if the server refuses it; text goes in only once the server has it, and a
 * refusal leaves the box as it was. Every refusal is logged and told to the
 * person; what worked is announced to screen readers.
 */
export function useCommentActions({ tutorialId, sort, dispatch }: Readonly<Options>) {
  const client = useApolloClient();
  const confirm = useConfirm();
  const { t } = useTranslation();
  const [announcement, setAnnouncement] = useState('');

  const refused = useCallback(
    (event: string, error: unknown, failure: string) => {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, event, { message: messageOf(error) });
      notifyError(t(failure));
    },
    [t],
  );

  /** Runs a mutation and hands back its data; an empty answer counts as a failure. */
  const send = useCallback(
    async <TData>(mutation: DocumentNode, variables: Record<string, unknown>): Promise<TData> => {
      const { data } = await client.mutate<TData>({ mutation, variables });
      if (!data) throw new Error('learning-no-answer');
      return data;
    },
    [client],
  );

  /**
   * Moves the video's own `comment_count` wherever the page holds it, so the
   * count beside the player follows the thread. Hands back how to put it back.
   */
  const bumpCount = useCallback(
    (delta: number) => {
      const id = client.cache.identify({ __typename: 'Tutorial', id: tutorialId });
      let applied = 0;
      client.cache.modify({
        id,
        fields: {
          comment_count: (count: number) => {
            applied = Math.max(0, count + delta) - count;
            return count + applied;
          },
        },
      });
      return () => {
        client.cache.modify({ id, fields: { comment_count: (count: number) => count - applied } });
      };
    },
    [client, tutorialId],
  );

  const post = useCallback(
    async (text: string, parentId: string | null): Promise<boolean> => {
      const undoCount = bumpCount(1);
      try {
        const data = await send<AddLearningCommentData>(ADD_LEARNING_COMMENT, { tutorial_id: tutorialId, text, parent_id: parentId });
        const placement = parentId || sort === 'OLDEST' ? 'end' : 'start';
        dispatch({ type: 'added', item: data.addTutorialComment, placement });
        setAnnouncement(t(parentId ? 'learning.comments.replyPosted' : 'learning.comments.posted'));
        return true;
      } catch (error) {
        undoCount();
        refused('commentAdd', error, 'learning.comments.addFailed');
        return false;
      }
    },
    [bumpCount, dispatch, refused, send, sort, t, tutorialId],
  );

  const edit = useCallback(
    async (comment: LearningCommentItem, text: string): Promise<boolean> => {
      try {
        const data = await send<EditLearningCommentData>(EDIT_LEARNING_COMMENT, { comment_id: comment.id, text });
        dispatch({ type: 'patch', id: comment.id, patch: data.editTutorialComment });
        setAnnouncement(t('learning.comments.updatedOk'));
        return true;
      } catch (error) {
        refused('commentEdit', error, 'learning.comments.editFailed');
        return false;
      }
    },
    [dispatch, refused, send, t],
  );

  const like = useCallback(
    async (comment: LearningCommentItem) => {
      const flipped = withLikeFlipped(comment);
      dispatch({ type: 'patch', id: comment.id, patch: { liked_by_me: flipped.liked_by_me, like_count: flipped.like_count } });
      try {
        const data = await send<ToggleCommentLikeData>(TOGGLE_LEARNING_COMMENT_LIKE, { comment_id: comment.id });
        const { liked, like_count: likeCount } = data.toggleTutorialCommentLike;
        dispatch({ type: 'patch', id: comment.id, patch: { liked_by_me: liked, like_count: likeCount } });
      } catch (error) {
        dispatch({ type: 'patch', id: comment.id, patch: { liked_by_me: comment.liked_by_me, like_count: comment.like_count } });
        refused('commentLike', error, 'learning.comments.likeFailed');
      }
    },
    [dispatch, refused, send],
  );

  const share = useCallback(
    async (comment: LearningCommentItem) => {
      const copied = await copyToClipboard(commentShareLink(globalThis.location.origin, tutorialId, comment.id));
      if (!copied) {
        notifyError(t('learning.comments.shareFailed'));
        return;
      }
      notifySuccess(t('learning.comments.linkCopied'));
      try {
        const data = await send<RecordCommentShareData>(RECORD_LEARNING_COMMENT_SHARE, { comment_id: comment.id });
        dispatch({ type: 'patch', id: comment.id, patch: { share_count: data.recordTutorialCommentShare.count } });
      } catch (error) {
        // The link is copied either way; only the count is missed.
        LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'commentShare', { message: messageOf(error) });
      }
    },
    [dispatch, send, t, tutorialId],
  );

  /** Deletes the person's own comment after they confirm; one with replies stays as a removed placeholder. */
  const removeMine = useCallback(
    async (comment: LearningCommentItem) => {
      const sure = await confirm({
        title: t('learning.comments.deleteTitle'),
        message: t('learning.comments.deleteBody'),
        confirmLabel: t('learning.comments.deleteConfirm'),
        destructive: true,
      });
      if (!sure) return;
      const undoCount = bumpCount(-1);
      try {
        const data = await send<{ deleteMyTutorialComment: boolean }>(DELETE_MY_LEARNING_COMMENT, { comment_id: comment.id });
        if (!data.deleteMyTutorialComment) throw new Error('learning-comment-delete-refused');
        dispatch(comment.reply_count > 0 ? { type: 'patch', id: comment.id, patch: asRemoved(comment) } : { type: 'dropped', id: comment.id });
        setAnnouncement(t('learning.comments.deleted'));
      } catch (error) {
        undoCount();
        refused('commentDelete', error, 'learning.comments.deleteFailed');
      }
    },
    [bumpCount, confirm, dispatch, refused, send, t],
  );

  /** A moderator hides a comment's text for everyone; the reason is kept by the server. */
  const moderate = useCallback(
    async (comment: LearningCommentItem, reason: string): Promise<boolean> => {
      const undoCount = bumpCount(-1);
      try {
        const data = await send<{ removeTutorialComment: boolean }>(REMOVE_LEARNING_COMMENT, { comment_id: comment.id, reason: reason || null });
        if (!data.removeTutorialComment) throw new Error('learning-comment-remove-refused');
        dispatch({ type: 'patch', id: comment.id, patch: asRemoved(comment) });
        setAnnouncement(t('learning.comments.removedOk'));
        return true;
      } catch (error) {
        undoCount();
        refused('commentRemove', error, 'learning.comments.removeFailed');
        return false;
      }
    },
    [bumpCount, dispatch, refused, send, t],
  );

  return { announcement, post, edit, like, share, removeMine, moderate };
}
