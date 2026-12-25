import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useTranslation, type SearchExtraSource } from '@duncit/shell';
import { formatTutorialDuration } from '@duncit/utils';
import { portalName, watchPath } from '../lib/learning';
import { readLearningLanguage } from '../lib/useLearningLanguage';
import { LEARNING_VIDEO_SEARCH } from './queries';

interface VideoHit {
  id: string;
  title: string;
  thumbnail_url: string | null;
  duration_sec: number;
  playlist: string | null;
  portal: string | null;
}

/**
 * The Learning videos in the header search: thumbnail, title, playlist and
 * length, each opening its video. The server only ever returns the videos the
 * signed-in person may watch.
 */
export function useVideoSearchSource(): SearchExtraSource {
  const client = useApolloClient();
  const { t } = useTranslation();
  return useMemo(
    () => ({
      id: 'learning-videos',
      heading: t('learning.search.videos'),
      failedMessage: t('learning.search.failed'),
      search: async (text: string) => {
        const { data } = await client.query<{ staffLearnings: { rows: VideoHit[] } }>({
          query: LEARNING_VIDEO_SEARCH,
          variables: { search: text, language: readLearningLanguage() },
          // A video added a minute ago has to be found now.
          fetchPolicy: 'network-only',
        });
        return (data?.staffLearnings.rows ?? []).map((video) => ({
          id: video.id,
          title: video.title,
          subtitle: video.playlist ?? (video.portal ? portalName(t, { portal: video.portal }) : null),
          thumbnailUrl: video.thumbnail_url,
          meta: formatTutorialDuration(video.duration_sec),
          path: watchPath(video.id),
        }));
      },
    }),
    [client, t],
  );
}
