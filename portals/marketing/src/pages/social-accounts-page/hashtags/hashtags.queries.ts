import { gql } from '@apollo/client';
import type { SocialHashtagEdge } from '../hashtag-search-form';

/** A public Instagram post with the hashtag; likes is null when its owner hides them (never 0 for "not given"). */
export interface SocialHashtagPost {
  id: string;
  caption: string;
  media_type: string;
  permalink: string;
  posted_at: string | null;
  likes: number | null;
  comments: number | null;
}

export interface SocialHashtagSearch {
  hashtag: string;
  hashtag_id: string;
  edge: SocialHashtagEdge;
  account_id: string;
  account_name: string;
  used_this_week: number;
  weekly_limit: number;
  posts: SocialHashtagPost[];
}

export const SOCIAL_HASHTAG_SEARCH = gql`
  query SocialHashtagSearch($hashtag: String!, $edge: SocialHashtagEdge, $account_id: ID) {
    socialHashtagSearch(hashtag: $hashtag, edge: $edge, account_id: $account_id) {
      hashtag
      hashtag_id
      edge
      account_id
      account_name
      used_this_week
      weekly_limit
      posts {
        id
        caption
        media_type
        permalink
        posted_at
        likes
        comments
      }
    }
  }
`;
