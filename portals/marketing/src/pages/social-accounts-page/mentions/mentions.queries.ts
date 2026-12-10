import { gql } from '@apollo/client';
import type { SocialPlatform } from '../queries';

export type SocialMentionKind = 'CAPTION' | 'COMMENT';

/** Someone @mentioned one of our accounts; empty texts when what they wrote could not be read (read_error says why). */
export interface SocialMention {
  id: string;
  account_id: string;
  account_name: string;
  platform: SocialPlatform;
  kind: SocialMentionKind;
  username: string;
  text: string;
  permalink: string;
  media_type: string;
  mentioned_at: string;
  read_error: string;
}

export const SOCIAL_MENTIONS = gql`
  query SocialMentions($account_id: ID, $limit: Int) {
    socialMentions(account_id: $account_id, limit: $limit) {
      id
      account_id
      account_name
      platform
      kind
      username
      text
      permalink
      media_type
      mentioned_at
      read_error
    }
  }
`;
