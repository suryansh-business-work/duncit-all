import { gql } from '@apollo/client';
import { SOCIAL_FIGURE_FIELDS, type SocialCampaignFigure } from '../../campaigns/social/queries';
import type { SocialCalendarItem } from '../publish.queries';
import type { SocialPlatform } from '../queries';

/** What one network says of a post that is out on it. */
export interface SocialPostInsight {
  account_id: string;
  /** Empty once the account is no longer connected. */
  account_name: string;
  platform: SocialPlatform;
  /** The post as the account's sync read it back; null until it has. */
  synced_post_id: string | null;
  /** When it was noticed that the network no longer has it. */
  deleted_at: string | null;
  /** When the network last gave figures; null when it never has. */
  read_at: string | null;
  /** Why the figures are no newer than that; empty when they are the network's last word. */
  read_error: string;
  engagement_rate: number | null;
  figures: SocialCampaignFigure[];
}

/** A post of the calendar: written in Duncit, or read back from a network. */
export type PostKind = SocialCalendarItem['kind'];

/** `$refresh` asks the networks now; left out, only where their last figures have gone stale. */
export const SOCIAL_POST_INSIGHTS = gql`
  query SocialPostInsights($kind: SocialCalendarKind!, $id: ID!, $refresh: Boolean) {
    socialPostInsights(kind: $kind, id: $id, refresh: $refresh) {
      account_id
      account_name
      platform
      synced_post_id
      deleted_at
      read_at
      read_error
      engagement_rate
      figures {
        ...SocialCampaignFigureFields
      }
    }
  }
  ${SOCIAL_FIGURE_FIELDS}
`;
