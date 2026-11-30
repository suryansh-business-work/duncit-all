import { gql } from '@apollo/client';
import type { CampaignChannel } from '../channels';
import { CAMPAIGN_FIELDS, type CampaignHeatCell, type CampaignPoint, type CampaignRow } from '../queries';

/** What campaigns came to in a window of time. */
export interface CampaignFigures {
  campaigns: number;
  reachable: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  replied: number;
  unsubscribed: number;
  skipped: number;
  failed: number;
  conversions: number;
  revenue: number;
  cost: number;
  /** Each rate is 0 to 1. */
  delivery_rate: number;
  open_rate: number;
  click_rate: number;
  unsubscribe_rate: number;
  conversion_rate: number;
}

export interface CampaignChannelFigures extends CampaignFigures {
  channel: CampaignChannel;
}

/** The headline figures alone, for the strip above a list. */
export interface CampaignHeadline {
  currency: string;
  totals: CampaignFigures;
  previous: CampaignFigures;
}

export interface CampaignDashboard extends CampaignHeadline {
  by_channel: CampaignChannelFigures[];
  timeline: CampaignPoint[];
  heatmap: CampaignHeatCell[];
  top: CampaignRow[];
  upcoming: CampaignRow[];
  running: CampaignRow[];
  attention: CampaignRow[];
  drafts: number;
}

/** The dashboard, of messages and of posts: the one is opened and the other seen, so they are never added up. One a person does not work with is not asked for. */
export interface CampaignDashboardHalves {
  messages?: CampaignDashboard;
  posts?: CampaignDashboard;
}

const FIGURES = gql`
  fragment CampaignFiguresFields on CampaignFigures {
    campaigns
    reachable
    sent
    delivered
    opened
    clicked
    replied
    unsubscribed
    skipped
    failed
    conversions
    revenue
    cost
    delivery_rate
    open_rate
    click_rate
    unsubscribe_rate
    conversion_rate
  }
`;

export const CAMPAIGN_HEADLINE = gql`
  query CampaignHeadline($from: String!, $to: String!, $channels: [CampaignChannel!]) {
    campaignDashboard(from: $from, to: $to, channels: $channels) {
      currency
      totals {
        ...CampaignFiguresFields
      }
      previous {
        ...CampaignFiguresFields
      }
    }
  }
  ${FIGURES}
`;

const DASHBOARD = gql`
  fragment CampaignDashboardFields on CampaignDashboard {
    currency
    totals {
      ...CampaignFiguresFields
    }
    previous {
      ...CampaignFiguresFields
    }
    by_channel {
      channel
      campaigns
      reachable
      sent
      delivered
      opened
      clicked
      replied
      unsubscribed
      skipped
      failed
      conversions
      revenue
      cost
      delivery_rate
      open_rate
      click_rate
      unsubscribe_rate
      conversion_rate
    }
    timeline {
      at
      opened
      clicked
      delivered
    }
    heatmap {
      weekday
      hour
      count
    }
    top {
      ...CampaignFields
    }
    upcoming {
      ...CampaignFields
    }
    running {
      ...CampaignFields
    }
    attention {
      ...CampaignFields
    }
    drafts
  }
  ${FIGURES}
  ${CAMPAIGN_FIELDS}
`;

export const CAMPAIGN_DASHBOARD = gql`
  query CampaignDashboard($from: String!, $to: String!, $messages: [CampaignChannel!]!, $withMessages: Boolean!, $posts: [CampaignChannel!]!, $withPosts: Boolean!) {
    messages: campaignDashboard(from: $from, to: $to, channels: $messages) @include(if: $withMessages) {
      ...CampaignDashboardFields
    }
    posts: campaignDashboard(from: $from, to: $to, channels: $posts) @include(if: $withPosts) {
      ...CampaignDashboardFields
    }
  }
  ${DASHBOARD}
`;
