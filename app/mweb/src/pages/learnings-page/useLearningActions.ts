import { useCallback, useRef } from 'react';
import { useMutation } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { tutorialShareUrl } from '@duncit/utils';
import { shareUrl } from '../../lib/share-link';
import { notifyError, notifySuccess } from '../../components/notify';
import { useTranslation } from '../../i18n/useTranslation';
import {
  MARK_LEARNING_WATCHED,
  RECORD_LEARNING_PLAY,
  RECORD_LEARNING_SHARE,
  TOGGLE_LEARNING_LIKE,
  type LearningCard,
  type MarkWatchedData,
  type RecordShareData,
  type ToggleLikeData,
} from './queries';

export type LearningPatch = (id: string, change: Partial<LearningCard>) => void;

/** Closing the share sheet rejects with AbortError — not a failure. */
const isDismissed = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/** Like, share, "started" and "watched" for a Learnings card. Native twin: useTutorialActions. */
export function useLearningActions(patch: LearningPatch) {
  const { t } = useTranslation();
  const [toggleLike] = useMutation<ToggleLikeData>(TOGGLE_LEARNING_LIKE);
  const [markWatched] = useMutation<MarkWatchedData>(MARK_LEARNING_WATCHED);
  const [recordPlay] = useMutation(RECORD_LEARNING_PLAY);
  const [recordShare] = useMutation<RecordShareData>(RECORD_LEARNING_SHARE);
  // One call per video per visit — the server is idempotent anyway.
  const sentWatched = useRef(new Set<string>());
  const sentPlay = useRef(new Set<string>());

  const like = useCallback(
    async (card: LearningCard) => {
      const liked = !card.liked_by_me;
      patch(card.id, { liked_by_me: liked, like_count: Math.max(0, card.like_count + (liked ? 1 : -1)) });
      try {
        const { data } = await toggleLike({ variables: { tutorial_id: card.id } });
        const result = data?.toggleTutorialLike;
        if (result) patch(card.id, { liked_by_me: result.liked, like_count: result.like_count });
      } catch (error) {
        logs.mWeb.warn('LearningsPage', 'toggleLike', { error });
        patch(card.id, { liked_by_me: card.liked_by_me, like_count: card.like_count });
        notifyError(t('mweb.tutorials.likeFailed'));
      }
    },
    [patch, t, toggleLike],
  );

  const started = useCallback(
    (card: LearningCard) => {
      if (sentPlay.current.has(card.id)) return;
      sentPlay.current.add(card.id);
      recordPlay({ variables: { tutorial_id: card.id } }).catch((error: unknown) => {
        // Not recorded: the next start tries again.
        sentPlay.current.delete(card.id);
        logs.mWeb.warn('LearningsPage', 'recordPlay', { error });
      });
    },
    [recordPlay],
  );

  const watched = useCallback(
    (card: LearningCard) => {
      if (sentWatched.current.has(card.id)) return;
      sentWatched.current.add(card.id);
      patch(card.id, { watched_by_me: true });
      markWatched({ variables: { tutorial_id: card.id } }).catch((error: unknown) => {
        // The badge stays: a retry on the next visit records it server-side.
        sentWatched.current.delete(card.id);
        logs.mWeb.warn('LearningsPage', 'markWatched', { error });
      });
    },
    [markWatched, patch],
  );

  /** Counting the share is ours to do, never a reason to bother the person who shared. */
  const countShare = useCallback(
    async (card: LearningCard) => {
      try {
        const { data } = await recordShare({ variables: { tutorial_id: card.id } });
        if (data) patch(card.id, { share_count: data.recordTutorialShare.count });
      } catch (error) {
        logs.mWeb.warn('LearningsPage', 'recordShare', { error });
      }
    },
    [patch, recordShare],
  );

  const share = useCallback(
    async (card: LearningCard) => {
      // The tracked duncit.com link, whose card shows the video's own title and
      // cover; the plain one when it cannot be minted.
      const url = await shareUrl('TUTORIAL', card.id, tutorialShareUrl(globalThis.location.origin, card.id));
      const text = t('mweb.tutorials.shareText', { vars: { title: card.title } });
      try {
        if (navigator.share) {
          await navigator.share({ title: card.title, text, url });
        } else {
          await navigator.clipboard.writeText(`${text} ${url}`);
          notifySuccess(t('mweb.tutorials.shareCopied'));
        }
      } catch (error) {
        if (isDismissed(error)) return;
        logs.mWeb.warn('LearningsPage', 'share', { error });
        notifyError(t('mweb.tutorials.shareFailed'));
        return;
      }
      await countShare(card);
    },
    [countShare, t],
  );

  return { like, started, watched, share };
}
