import { useCallback, useEffect, useState } from 'react';
import type { DocumentNode } from 'graphql';
import { useApolloClient } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from '../learning-player/learning';
import { DOWNLOAD_ENGAGEMENT, RECORD_ENGAGEMENT_SHARE, TOGGLE_ENGAGEMENT_LIKE, TOGGLE_ENGAGEMENT_SAVE } from './queries';

/** The numbers and marks of one video, as the engagement bar needs them (the fields of `LEARNING_ENGAGEMENT_FIELDS`). */
export interface LearningEngagementSource {
  id: string;
  like_count: number;
  liked_by_me: boolean;
  save_count: number;
  saved_by_me: boolean;
  share_count: number;
  download_count: number;
  comment_count: number;
}

interface EngagementView {
  liked: boolean;
  likes: number;
  saved: boolean;
  saves: number;
  shares: number;
  downloads: number;
}

interface LikeAnswer {
  toggleTutorialLike: { liked: boolean; like_count: number };
}

interface SaveAnswer {
  toggleTutorialSave: { saved: boolean; save_count: number };
}

const flip = (on: boolean, count: number) => Math.max(0, count + (on ? -1 : 1));

/**
 * Like, save, share and download for one video. Like and save show at once and
 * are put back if the server refuses; every refusal is logged and told to the
 * person. The view follows the video again whenever its numbers change.
 */
export function useLearningEngagement(video: LearningEngagementSource, shareUrl?: string) {
  const client = useApolloClient();
  const { t } = useTranslation();
  const { id, like_count: likes, liked_by_me: liked, save_count: saves, saved_by_me: saved, share_count: shares, download_count: downloads } = video;
  const [view, setView] = useState<EngagementView>({ liked, likes, saved, saves, shares, downloads });

  useEffect(() => {
    setView({ liked, likes, saved, saves, shares, downloads });
  }, [id, liked, likes, saved, saves, shares, downloads]);

  const refused = useCallback(
    (event: string, error: unknown, failure: string) => {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, event, { message: messageOf(error) });
      notifyError(t(failure));
    },
    [t],
  );

  const send = useCallback(
    async <TData>(mutation: DocumentNode): Promise<TData> => {
      const { data } = await client.mutate<TData>({ mutation, variables: { tutorial_id: id } });
      if (!data) throw new Error('The server sent no answer');
      return data;
    },
    [client, id],
  );

  const like = useCallback(async () => {
    const wasLiked = view.liked;
    const wasLikes = view.likes;
    setView((now) => ({ ...now, liked: !wasLiked, likes: flip(wasLiked, wasLikes) }));
    try {
      const { toggleTutorialLike } = await send<LikeAnswer>(TOGGLE_ENGAGEMENT_LIKE);
      setView((now) => ({ ...now, liked: toggleTutorialLike.liked, likes: toggleTutorialLike.like_count }));
    } catch (error) {
      setView((now) => ({ ...now, liked: wasLiked, likes: wasLikes }));
      refused('engagementLike', error, 'learning.engagement.likeFailed');
    }
  }, [refused, send, view]);

  const save = useCallback(async () => {
    const wasSaved = view.saved;
    const wasSaves = view.saves;
    setView((now) => ({ ...now, saved: !wasSaved, saves: flip(wasSaved, wasSaves) }));
    try {
      const { toggleTutorialSave } = await send<SaveAnswer>(TOGGLE_ENGAGEMENT_SAVE);
      setView((now) => ({ ...now, saved: toggleTutorialSave.saved, saves: toggleTutorialSave.save_count }));
    } catch (error) {
      setView((now) => ({ ...now, saved: wasSaved, saves: wasSaves }));
      refused('engagementSave', error, 'learning.engagement.saveFailed');
    }
  }, [refused, send, view]);

  const share = useCallback(async () => {
    const link = shareUrl ?? `${globalThis.location.origin}/watch/${encodeURIComponent(id)}`;
    if (!(await copyToClipboard(link))) {
      notifyError(t('learning.engagement.shareFailed'));
      return;
    }
    notifySuccess(t('learning.engagement.linkCopied'));
    try {
      const { recordTutorialShare } = await send<{ recordTutorialShare: { count: number } }>(RECORD_ENGAGEMENT_SHARE);
      setView((now) => ({ ...now, shares: recordTutorialShare.count }));
    } catch (error) {
      // The link is copied either way; only the count is missed.
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'engagementShare', { message: messageOf(error) });
    }
  }, [id, send, shareUrl, t]);

  const download = useCallback(async () => {
    try {
      const { downloadTutorial } = await send<{ downloadTutorial: { url: string; file_name: string } }>(DOWNLOAD_ENGAGEMENT);
      const link = document.createElement('a');
      link.href = downloadTutorial.url;
      link.download = downloadTutorial.file_name;
      link.rel = 'noopener';
      link.click();
    } catch (error) {
      refused('engagementDownload', error, 'learning.engagement.downloadFailed');
    }
  }, [refused, send]);

  return { view, like, save, share, download };
}
