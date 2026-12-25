import { useCallback, useEffect, useState } from 'react';
import type { DocumentNode } from 'graphql';
import { useApolloClient } from '@apollo/client/react';
import { notifyError } from '@duncit/dialogs';
import { useTranslation } from '../i18n/useTranslation';
import { downloadFailureKey, LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from '../learning-player/learning';
import { DOWNLOAD_ENGAGEMENT, RECORD_ENGAGEMENT_SHARE, TOGGLE_ENGAGEMENT_LIKE, TOGGLE_ENGAGEMENT_SAVE } from './queries';

/** The numbers and marks of one video, as the engagement bar needs them (the fields of `LEARNING_ENGAGEMENT_FIELDS`). */
export interface LearningEngagementSource {
  id: string;
  /** What Share calls the video; the page's own title when left out. */
  title?: string;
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

interface MarkAnswer {
  on: boolean;
  count: number;
}

/** What differs between a like and a save: where each is held and what the server calls it. */
const LIKE = {
  mutation: TOGGLE_ENGAGEMENT_LIKE,
  on: 'liked',
  count: 'likes',
  cachedOn: 'liked_by_me',
  cachedCount: 'like_count',
  event: 'engagementLike',
  failure: 'learning.engagement.likeFailed',
  read: (data: { toggleTutorialLike: { liked: boolean; like_count: number } }): MarkAnswer => ({
    on: data.toggleTutorialLike.liked,
    count: data.toggleTutorialLike.like_count,
  }),
} as const;

const SAVE = {
  mutation: TOGGLE_ENGAGEMENT_SAVE,
  on: 'saved',
  count: 'saves',
  cachedOn: 'saved_by_me',
  cachedCount: 'save_count',
  event: 'engagementSave',
  failure: 'learning.engagement.saveFailed',
  read: (data: { toggleTutorialSave: { saved: boolean; save_count: number } }): MarkAnswer => ({
    on: data.toggleTutorialSave.saved,
    count: data.toggleTutorialSave.save_count,
  }),
} as const;

/** Videos a share has already been counted for on this page load; the server counts one a day per person. */
const sharedHere = new Set<string>();

const flip = (on: boolean, count: number) => Math.max(0, count + (on ? -1 : 1));

/**
 * Like, save, share and download for one video. A like, a save and a share show
 * at once, on the bar and wherever the cache holds the video, and are put back
 * if the server refuses; every refusal is logged and told to the person. The
 * view follows the video again whenever its numbers change.
 *
 * The cache is moved by one, never overwritten: a list's video adds up every
 * language's numbers, while the server answers for this recording alone.
 */
export function useLearningEngagement(video: LearningEngagementSource) {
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
      if (!data) throw new Error('learning-no-answer');
      return data;
    },
    [client, id],
  );

  /** Moves a count, and the viewer's mark, on the cached video. False when the cache does not hold it. */
  const patchCache = useCallback(
    (countField: string, delta: number, marks: Record<string, boolean> = {}) => {
      const fields: Record<string, (value: unknown) => unknown> = { [countField]: (value) => Math.max(0, Number(value) + delta) };
      for (const [name, on] of Object.entries(marks)) fields[name] = () => on;
      return client.cache.modify({ id: client.cache.identify({ __typename: 'Tutorial', id }), fields });
    },
    [client, id],
  );

  const toggle = useCallback(
    async <TData>(mark: typeof LIKE | typeof SAVE, read: (data: TData) => MarkAnswer) => {
      const wasOn = view[mark.on];
      const wasCount = view[mark.count];
      const delta = flip(wasOn, wasCount) - wasCount;
      setView((now) => ({ ...now, [mark.on]: !wasOn, [mark.count]: wasCount + delta }));
      const cached = patchCache(mark.cachedCount, delta, { [mark.cachedOn]: !wasOn });
      const undo = () => {
        setView((now) => ({ ...now, [mark.on]: wasOn, [mark.count]: wasCount }));
        if (cached) patchCache(mark.cachedCount, -delta, { [mark.cachedOn]: wasOn });
      };
      try {
        const answer = read(await send<TData>(mark.mutation));
        if (!cached) setView((now) => ({ ...now, [mark.on]: answer.on, [mark.count]: answer.count }));
        else if (answer.on === wasOn) undo();
      } catch (error) {
        undo();
        refused(mark.event, error, mark.failure);
      }
    },
    [patchCache, refused, send, view],
  );

  const like = useCallback(() => toggle(LIKE, LIKE.read), [toggle]);
  const save = useCallback(() => toggle(SAVE, SAVE.read), [toggle]);

  /** Tells the server the link has been handed out. The link has gone either way; a failure only misses the count. */
  const recordShare = useCallback(async () => {
    const first = !sharedHere.has(id);
    sharedHere.add(id);
    if (first) setView((now) => ({ ...now, shares: now.shares + 1 }));
    const cached = first && patchCache('share_count', 1);
    try {
      const { recordTutorialShare } = await send<{ recordTutorialShare: { count: number } }>(RECORD_ENGAGEMENT_SHARE);
      if (first && !cached) setView((now) => ({ ...now, shares: recordTutorialShare.count }));
    } catch (error) {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'engagementShare', { message: messageOf(error) });
      if (!first) return;
      sharedHere.delete(id);
      setView((now) => ({ ...now, shares: now.shares - 1 }));
      if (cached) patchCache('share_count', -1);
    }
  }, [id, patchCache, send]);

  const download = useCallback(async () => {
    try {
      const { downloadTutorial } = await send<{ downloadTutorial: { url: string; file_name: string } }>(DOWNLOAD_ENGAGEMENT);
      const link = document.createElement('a');
      link.href = downloadTutorial.url;
      link.download = downloadTutorial.file_name;
      link.rel = 'noopener';
      link.click();
    } catch (error) {
      refused('engagementDownload', error, downloadFailureKey(error, 'learning.engagement.downloadFailed'));
    }
  }, [refused, send]);

  return { view, like, save, recordShare, download };
}
