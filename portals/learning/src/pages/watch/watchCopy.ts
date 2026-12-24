import type { LearningWatchCopy, Translate } from '@duncit/shell';

/** The words the shared watch view needs, from this console's `learning.watch.*`. */
export function watchCopy(t: Translate): LearningWatchCopy {
  return {
    heading: t('learning.watch.playlist'),
    nowPlaying: t('learning.watch.nowPlaying'),
    showMore: t('learning.portal.showMore'),
    loading: t('learning.watch.loading'),
    empty: t('learning.watch.missing'),
    progress: ({ done, remaining }) => t('learning.watch.progress', { vars: { done, remaining } }),
    chapters: t('learning.watch.chapters'),
  };
}
