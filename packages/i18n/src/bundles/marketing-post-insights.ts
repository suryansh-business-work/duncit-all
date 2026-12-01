import type { NestedCatalogue } from '../catalogue';

/** Marketing › Social Calendar: a post opened, and what the networks say of it once it is out. */
export const MARKETING_POST_INSIGHTS_BUNDLE: NestedCatalogue = {
  marketing: {
    postInsights: {
      heading: 'Insights',
      title: '{network} insights',
      later: 'Insights from each network show here once the post is out.',
      loading: 'Asking the networks',
      loadingPost: 'Opening the post',
      stale: 'No newer figures than these could be read. {why}',
      deleted: '{network} no longer has this post. It was found missing {time}.',
      unsynced: 'Comments, the AI analysis and the account’s usual numbers show here once the account’s next sync has read this post.',
      asSynced: 'Numbers from the account’s last sync.',
      mediaItem: 'Media {n} of {total}',
      // What each figure of one post counts.
      viewsHint: 'How often it was seen',
      reachHint: 'People who saw it',
      postClicksHint: 'Clicks anywhere on it',
      profileVisitsHint: 'Visits that came from it',
      followsHint: 'People who followed from it',
      videoViewsHint: 'How often it was played',
      watchTimeHint: 'How long it was watched in all',
      averageWatchHint: 'How long it was watched each time',
    },
  },
};
