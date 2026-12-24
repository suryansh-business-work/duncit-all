import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from '../learning-player/learning';
import { locateComment } from './commentLogic';
import { LEARNING_COMMENT_LIST } from './queries';
import { emptyThread, threadReducer } from './thread';
import {
  COMMENT_PAGE_SIZE,
  REPLY_PAGE_SIZE,
  TOP_LEVEL,
  type LearningCommentSort,
  type LearningCommentsData,
  type LoadBranchPage,
} from './types';

/**
 * The comments of one video, read a page of one branch at a time: the top
 * level in the chosen order, the replies under a comment oldest first. A new
 * video or a new order starts the thread again; an answer that arrives for the
 * old one is dropped. `focusId` (a shared link's `?c=`) is searched for after
 * the first page, and the replies it sits under are opened.
 */
export function useCommentThread(tutorialId: string, sort: LearningCommentSort, focusId?: string) {
  const client = useApolloClient();
  const [thread, dispatch] = useReducer(threadReducer, undefined, emptyThread);
  const [focused, setFocused] = useState('');
  const epoch = useRef(0);

  const loadPage = useCallback<LoadBranchPage>(
    async (key, page) => {
      const mine = epoch.current;
      const top = key === TOP_LEVEL;
      dispatch({ type: 'loading', key, page });
      try {
        const { data } = await client.query<LearningCommentsData>({
          query: LEARNING_COMMENT_LIST,
          variables: {
            tutorial_id: tutorialId,
            parent_id: top ? null : key,
            sort: top ? sort : 'OLDEST',
            page,
            page_size: top ? COMMENT_PAGE_SIZE : REPLY_PAGE_SIZE,
          },
          fetchPolicy: 'network-only',
        });
        if (!data) throw new Error('The comments came back empty');
        if (mine === epoch.current) dispatch({ type: 'loaded', key, result: data.tutorialComments });
        return data.tutorialComments;
      } catch (error) {
        LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'commentsLoad', { message: messageOf(error), key, page });
        if (mine === epoch.current) dispatch({ type: 'failed', key, page });
        throw error;
      }
    },
    [client, tutorialId, sort],
  );

  useEffect(() => {
    epoch.current += 1;
    dispatch({ type: 'reset' });
    setFocused('');
    if (!focusId) {
      loadPage(TOP_LEVEL, 1).catch(() => undefined);
      return;
    }
    // The search ends the moment the thread it belongs to is replaced.
    let live = true;
    const load: LoadBranchPage = (key, page) => (live ? loadPage(key, page) : Promise.reject(new Error('The thread changed')));
    locateComment(focusId, load)
      .then((path) => {
        if (!path) return;
        dispatch({ type: 'open', keys: path.slice(1), open: true });
        setFocused(focusId);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [loadPage, focusId]);

  /** The next page of a branch, when it has one and is not being read. */
  const loadMore = useCallback(
    (key: string) => {
      const branch = thread.branches[key];
      if (!branch?.hasMore || branch.more === 'loading') return;
      loadPage(key, branch.page + 1).catch(() => undefined);
    },
    [loadPage, thread.branches],
  );

  /** Reads a branch's first page again (after a failure). */
  const retry = useCallback(
    async (key: string): Promise<void> => {
      await loadPage(key, 1).catch(() => undefined);
    },
    [loadPage],
  );

  /** Opens or closes the replies under a comment. */
  const toggleReplies = useCallback((key: string) => dispatch({ type: 'open', keys: [key], open: !thread.open[key] }), [thread.open]);

  return { thread, dispatch, focused, loadMore, retry, toggleReplies };
}
