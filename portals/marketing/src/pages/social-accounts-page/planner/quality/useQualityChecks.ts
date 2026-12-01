import { useCallback, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notify, useConfirm } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { PUBLISH_LISTS } from '../../publish.queries';
import type { PostProblem } from '../bulk/useBulkChanges';
import { keyOf, refOf } from '../planner';
import { CHECK_SOCIAL_POSTS_QUALITY, type PostRef, type QualityCheckResult } from '../queries';

/** What shows a score: the lists, the open post, and the open quality itself. */
const REFRESH = [...PUBLISH_LISTS, 'SocialScheduledPost', 'SocialPostQuality'];
/** How many posts one request checks: few enough that it answers before any proxy gives up on it. */
const BATCH = 5;
/** From here on the number of AI calls is said first. */
const ASK_FROM = 11;

export interface QualityProgress {
  done: number;
  total: number;
}

/** A post to check; its words name it when it could not be. */
export type CheckedPost = PostRef & { text?: string };

/**
 * Checks posts a few at a time, showing how far it has come. A post that could
 * not be checked is handed to `onProblems` with the reason; a request that fails
 * stops the rest, and what was checked before stays checked.
 */
export function useQualityChecks(onProblems: (problems: PostProblem[]) => void) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [progress, setProgress] = useState<QualityProgress | null>(null);
  const [checkMut] = useMutation<{ checkSocialPostsQuality: QualityCheckResult[] }>(CHECK_SOCIAL_POSTS_QUALITY);

  const check = useCallback(
    async (posts: readonly CheckedPost[]) => {
      const total = posts.length;
      if (total >= ASK_FROM) {
        const sure = await confirm({ title: t('marketing.planner.checkManyTitle', { count: total }), message: t('marketing.planner.checkManyBody') });
        if (!sure) return;
      }
      const texts = new Map(posts.map((post) => [keyOf(post), post.text]));

      const checkFrom = async (start: number, found: QualityCheckResult[]): Promise<QualityCheckResult[]> => {
        setProgress({ done: start, total });
        if (start >= total) return found;
        const refs = posts.slice(start, start + BATCH).map(refOf);
        const last = start + BATCH >= total;
        const { data } = await checkMut({ variables: { posts: refs }, refetchQueries: last ? REFRESH : [] });
        return checkFrom(start + BATCH, [...found, ...(data?.checkSocialPostsQuality ?? [])]);
      };

      try {
        const results = await checkFrom(0, []);
        const failed = results.filter((result) => !result.quality);
        onProblems(failed.map((result) => ({ key: keyOf(result), text: texts.get(keyOf(result)) || t('marketing.planner.noText'), message: result.message ?? '' })));
        const checked = results.length - failed.length;
        if (checked > 0) notify(t('marketing.planner.checked', { count: checked }), 'success');
      } catch (error) {
        notify(parseApiError(error), 'error');
      } finally {
        setProgress(null);
      }
    },
    [checkMut, confirm, onProblems, t]
  );

  return { check, progress };
}
