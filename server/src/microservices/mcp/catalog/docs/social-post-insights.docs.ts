import type { FieldDocs } from '../field-docs';

/** Marketing › Social Calendar: how one post did. */

export const SOCIAL_POST_INSIGHTS_DOCS: FieldDocs = {
  'QUERY:socialPostInsights': {
    summary:
      'Marketing: how one post on the social calendar did, in its networks’ own figures (views, reach, engagement, saves, watch time and so on): one entry per account it is out on, none before it is. A figure the network does not give has a gap and a why: report those, never a zero. With read_error the figures are older ones, from read_at: say so. A post with deleted_at is gone from its network; no network says who did it, so never name anybody. For the account’s usual numbers, the AI analysis and the comments, call marketing_social_post with synced_post_id.',
    args: {
      kind: 'PLANNED or PUBLISHED, as marketing_social_calendar gave it. A post from marketing_social_posts_table is PUBLISHED.',
      id: 'The post’s id, from the same place.',
      refresh: 'Ask the networks now, at most once a minute. Left out, they are asked when their figures are over 15 minutes old. Nothing is published.',
    },
  },
};
