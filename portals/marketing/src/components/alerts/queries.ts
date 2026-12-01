import { gql } from '@apollo/client';
import type { SocialPlatform } from '../../pages/social-accounts-page/queries';

export const ALERT_KINDS = ['DM', 'COMMENT', 'AI_HANDOVER', 'APPROVAL', 'POST_FAILED', 'POST_PUBLISHED', 'POST_DELETED', 'ACCOUNT_TROUBLE', 'AD_REQUEST'] as const;
export type MarketingAlertKind = (typeof ALERT_KINDS)[number];
export type MarketingAlertMute = 'OFF' | 'HOUR' | 'EIGHT_HOURS' | 'ALWAYS';

export interface MarketingAlert {
  id: string;
  kind: MarketingAlertKind;
  at: string;
  ref_id: string;
  platform: SocialPlatform | null;
  account_name: string;
  who: string;
  text: string;
  /** It happened after this person last opened the bell. */
  unread: boolean;
}

export interface MarketingAlertPrefs {
  muted: boolean;
  muted_until: string | null;
  off_kinds: MarketingAlertKind[];
}

export interface MarketingAlertFeed {
  items: MarketingAlert[];
  unread: number;
  prefs: MarketingAlertPrefs;
}

export interface MarketingAlertPrefsInput {
  mute?: MarketingAlertMute;
  off_kinds?: MarketingAlertKind[];
}

const FEED_FIELDS = gql`
  fragment MarketingAlertFeedFields on MarketingAlertFeed {
    items {
      id
      kind
      at
      ref_id
      platform
      account_name
      who
      text
      unread
    }
    unread
    prefs {
      muted
      muted_until
      off_kinds
    }
  }
`;

export const MARKETING_ALERTS = gql`
  query MarketingAlerts {
    marketingAlerts {
      ...MarketingAlertFeedFields
    }
  }
  ${FEED_FIELDS}
`;

export const MARK_MARKETING_ALERTS_SEEN = gql`
  mutation MarkMarketingAlertsSeen($up_to: String) {
    markMarketingAlertsSeen(up_to: $up_to) {
      ...MarketingAlertFeedFields
    }
  }
  ${FEED_FIELDS}
`;

export const SAVE_MARKETING_ALERT_PREFS = gql`
  mutation SaveMarketingAlertPrefs($input: MarketingAlertPrefsInput!) {
    saveMarketingAlertPrefs(input: $input) {
      ...MarketingAlertFeedFields
    }
  }
  ${FEED_FIELDS}
`;
