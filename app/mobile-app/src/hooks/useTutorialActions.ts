import { useCallback, useRef, useState } from 'react';
import { Share } from 'react-native';
import { tutorialShareUrl } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { config } from '@/constants/config';
import {
  MobileMarkTutorialWatchedDocument,
  MobileRecordTutorialPlayDocument,
  MobileRecordTutorialShareDocument,
  MobileToggleTutorialLikeDocument,
} from '@/graphql/tutorials';
import { graphqlRequest } from '@/services/graphql.client';
import { shareUrl } from '@/services/share-link';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

/** A line over the feed: something that failed, or a quiet confirmation. */
export interface TutorialNotice {
  text: string;
  failed: boolean;
}

export type TutorialPatch = (id: string, next: Partial<TutorialItem>) => void;

/**
 * Like, share, "started" and "watched" for the Learnings feed. The like is
 * optimistic and reverts with a message when the server refuses it; started and
 * watched are sent at most once per video per visit (the server is idempotent
 * anyway). mWeb twin: useLearningActions.
 */
export function useTutorialActions(patch: TutorialPatch) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<TutorialNotice | null>(null);
  const sentWatched = useRef(new Set<string>());
  const sentPlay = useRef(new Set<string>());

  const toggleLike = useCallback(
    async (item: TutorialItem) => {
      const liked = !item.liked_by_me;
      patch(item.id, {
        liked_by_me: liked,
        like_count: Math.max(0, item.like_count + (liked ? 1 : -1)),
      });
      try {
        const data = await graphqlRequest(
          MobileToggleTutorialLikeDocument,
          { tutorial_id: item.id },
          { auth: true },
        );
        const result = data.toggleTutorialLike;
        patch(item.id, { liked_by_me: result.liked, like_count: result.like_count });
      } catch {
        patch(item.id, { liked_by_me: item.liked_by_me, like_count: item.like_count });
        setNotice({ text: t('mweb.tutorials.likeFailed'), failed: true });
      }
    },
    [patch, t],
  );

  const markStarted = useCallback((item: TutorialItem) => {
    if (sentPlay.current.has(item.id)) return;
    sentPlay.current.add(item.id);
    graphqlRequest(
      MobileRecordTutorialPlayDocument,
      { tutorial_id: item.id },
      { auth: true },
    ).catch((error: unknown) => {
      // Not recorded: the next start tries again.
      sentPlay.current.delete(item.id);
      logs.mobileApp.warn('useTutorialActions', 'recordPlay', { error });
    });
  }, []);

  const markWatched = useCallback(
    (item: TutorialItem) => {
      if (sentWatched.current.has(item.id)) return;
      sentWatched.current.add(item.id);
      patch(item.id, { watched_by_me: true });
      graphqlRequest(
        MobileMarkTutorialWatchedDocument,
        { tutorial_id: item.id },
        { auth: true },
      ).catch((error: unknown) => {
        // Not recorded: let the next play-through try again.
        sentWatched.current.delete(item.id);
        patch(item.id, { watched_by_me: item.watched_by_me });
        logs.mobileApp.warn('useTutorialActions', 'markWatched', { error });
      });
    },
    [patch],
  );

  /** Counting the share is ours to do, never a reason to bother the person who shared. */
  const countShare = useCallback(
    async (item: TutorialItem) => {
      try {
        const data = await graphqlRequest(
          MobileRecordTutorialShareDocument,
          { tutorial_id: item.id },
          { auth: true },
        );
        patch(item.id, { share_count: data.recordTutorialShare.count });
      } catch (error) {
        logs.mobileApp.warn('useTutorialActions', 'recordShare', { error });
      }
    },
    [patch],
  );

  const share = useCallback(
    async (item: TutorialItem) => {
      try {
        // The tracked duncit.com link, whose card shows the video's own title and
        // cover; the plain one when it cannot be minted.
        const url = await shareUrl('TUTORIAL', item.id, tutorialShareUrl(config.webUrl, item.id));
        const result = await Share.share({
          message: `${t('mweb.tutorials.shareText', { vars: { title: item.title } })}\n${url}`,
        });
        if (result.action === Share.dismissedAction) return;
      } catch {
        setNotice({ text: t('mweb.tutorials.shareFailed'), failed: true });
        return;
      }
      await countShare(item);
    },
    [countShare, t],
  );

  return {
    toggleLike,
    markStarted,
    markWatched,
    share,
    notice,
    setNotice,
    clearNotice: () => setNotice(null),
  };
}
