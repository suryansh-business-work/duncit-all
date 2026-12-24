import { useCallback, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { fireAndForget } from '@duncit/logs';
import { hasWatchedEnough } from '@duncit/utils';
import { LEARNING_LOG_PAGE, LEARNING_LOGGER, messageOf } from './learning';
import { MARK_LEARNING_WATCHED, RECORD_LEARNING_PLAY, type MarkLearningWatchedData, type RecordLearningPlayData } from './queries';
import type { LearningVideo } from './types';

type Watchable = Pick<LearningVideo, 'id' | 'watched_by_me'>;

/**
 * What a viewer has played and watched, told to the server once each: the
 * first play of a video (`recordTutorialPlay`), and a video played far enough
 * or to the end (`markTutorialWatched`), which then shows as watched in the
 * playlist without reloading it.
 */
export function useLearningProgress() {
  const [recordPlay] = useMutation<RecordLearningPlayData>(RECORD_LEARNING_PLAY);
  const [markWatched] = useMutation<MarkLearningWatchedData>(MARK_LEARNING_WATCHED);
  const played = useRef(new Set<string>());
  const marking = useRef(new Set<string>());
  const [watchedNow, setWatchedNow] = useState<ReadonlySet<string>>(() => new Set());

  const onPlay = useCallback(
    (id: string) => {
      if (played.current.has(id)) return;
      played.current.add(id);
      fireAndForget(recordPlay({ variables: { tutorial_id: id } }), LEARNING_LOGGER, LEARNING_LOG_PAGE, 'recordPlay');
    },
    [recordPlay],
  );

  const onEnded = useCallback(
    (learning: Watchable) => {
      if (learning.watched_by_me || marking.current.has(learning.id)) return;
      marking.current.add(learning.id);
      markWatched({ variables: { tutorial_id: learning.id } })
        .then(() => setWatchedNow((ids) => new Set(ids).add(learning.id)))
        .catch((error: unknown) => {
          // Not counted: the next time it plays far enough it is asked again.
          marking.current.delete(learning.id);
          LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'markWatched', { message: messageOf(error) });
        });
    },
    [markWatched],
  );

  const onTime = useCallback(
    (learning: Watchable, position: number, duration: number) => {
      if (hasWatchedEnough(position, duration)) onEnded(learning);
    },
    [onEnded],
  );

  /** The server said this video is done (the heartbeat): tick it in the playlist now. */
  const markDone = useCallback((id: string) => setWatchedNow((ids) => (ids.has(id) ? ids : new Set(ids).add(id))), []);

  const isWatched = useCallback((learning: Watchable) => learning.watched_by_me || watchedNow.has(learning.id), [watchedNow]);

  return { onPlay, onTime, onEnded, isWatched, markDone };
}
