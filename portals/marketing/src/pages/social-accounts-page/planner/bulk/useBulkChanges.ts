import { useCallback, useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { PUBLISH_LISTS } from '../../publish.queries';
import { keyOf, refOf, type PlannerPost } from '../planner';
import {
  DELETE_SOCIAL_CALENDAR_POSTS,
  LABEL_SOCIAL_POSTS,
  MOVE_SOCIAL_POSTS_TO_DRAFTS,
  RESCHEDULE_SOCIAL_POSTS,
  type BulkResult,
} from '../queries';

/** A post that was left as it was, and why. */
export interface PostProblem {
  key: string;
  text: string;
  message: string;
}

/** The new time of posts: one for all, or how far each moves. */
export interface TimeChange {
  scheduled_at?: string;
  shift_minutes?: number;
}

const REFRESH = { refetchQueries: PUBLISH_LISTS };
/** A post open over the calendar shows its change too. Not after a delete: it would ask for a post that is gone. */
const REFRESH_OPEN = { refetchQueries: [...PUBLISH_LISTS, 'SocialScheduledPost'] };
const idsOf = (posts: readonly PlannerPost[]) => posts.map((post) => post.id);

/** What each bulk change says once it is done, as literal keys so the translation gate sees them. */
const DONE = {
  deleted: 'marketing.planner.deleted',
  rescheduled: 'marketing.planner.rescheduled',
  drafts: 'marketing.planner.movedToDrafts',
  labelled: 'marketing.planner.labelled',
} as const;

/**
 * The bulk changes themselves. Each says how many posts it changed and keeps
 * the ones it could not, with the server's reason, for the page to show. True
 * once the server has answered, whatever became of the posts.
 */
export function useBulkChanges() {
  const { t } = useTranslation();
  const [problems, setProblems] = useState<PostProblem[]>([]);
  const [removeMut] = useMutation<{ deleteSocialCalendarPosts: BulkResult }>(DELETE_SOCIAL_CALENDAR_POSTS, REFRESH);
  const [timeMut] = useMutation<{ rescheduleSocialPosts: BulkResult }>(RESCHEDULE_SOCIAL_POSTS, REFRESH_OPEN);
  const [draftsMut] = useMutation<{ moveSocialPostsToDrafts: BulkResult }>(MOVE_SOCIAL_POSTS_TO_DRAFTS, REFRESH_OPEN);
  const [labelMut] = useMutation<{ labelSocialPosts: BulkResult }>(LABEL_SOCIAL_POSTS, REFRESH_OPEN);

  const run = useCallback(
    async (posts: readonly PlannerPost[], change: () => Promise<BulkResult | undefined>, done: keyof typeof DONE): Promise<boolean> => {
      try {
        const result = await change();
        const texts = new Map(posts.map((post) => [keyOf(post), post.text]));
        const failed = (result?.results ?? []).filter((item) => !item.ok);
        setProblems(failed.map((item) => ({ key: keyOf(item), text: texts.get(keyOf(item)) || t('marketing.planner.noText'), message: item.message ?? '' })));
        if (result?.done) notify(t(DONE[done], { count: result.done }), 'success');
        return true;
      } catch (error) {
        notify(parseApiError(error), 'error');
        return false;
      }
    },
    [t]
  );

  return useMemo(
    () => ({
      problems,
      setProblems,
      remove: (posts: readonly PlannerPost[], fromNetworks: boolean) =>
        run(posts, async () => (await removeMut({ variables: { posts: posts.map(refOf), from_networks: fromNetworks } })).data?.deleteSocialCalendarPosts, 'deleted'),
      reschedule: (posts: readonly PlannerPost[], change: TimeChange) =>
        run(posts, async () => (await timeMut({ variables: { ids: idsOf(posts), ...change } })).data?.rescheduleSocialPosts, 'rescheduled'),
      toDrafts: (posts: readonly PlannerPost[]) =>
        run(posts, async () => (await draftsMut({ variables: { ids: idsOf(posts) } })).data?.moveSocialPostsToDrafts, 'drafts'),
      label: (posts: readonly PlannerPost[], add: string[], remove: string[]) =>
        run(posts, async () => (await labelMut({ variables: { ids: idsOf(posts), add, remove } })).data?.labelSocialPosts, 'labelled'),
    }),
    [draftsMut, labelMut, problems, removeMut, run, timeMut]
  );
}
