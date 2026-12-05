import { gql } from '@apollo/client';
import { SCHEDULED_POST_FIELDS, type SocialPostMedia, type SocialPostType, type SocialScheduledPost } from '../../social-accounts-page/publish.queries';
import type { SocialAccountStatus, SocialSentimentSummary } from '../../social-accounts-page/queries';
import type { SocialChannel } from '../channels';
import { CAMPAIGN_FIELDS, type CampaignScheduleInput } from '../queries';
import type { CampaignSource } from '../wizard/CampaignWizardPage';

/** Campaigns of posts on one network: what they hold, writing one, and what the networks say of them. */

export type SocialMetric =
  | 'VIEWS'
  | 'REACH'
  | 'ENGAGEMENT'
  | 'LIKES'
  | 'COMMENTS'
  | 'SHARES'
  | 'SAVES'
  | 'LINK_CLICKS'
  | 'POST_CLICKS'
  | 'PROFILE_VISITS'
  | 'FOLLOWS'
  | 'VIDEO_VIEWS'
  | 'WATCH_TIME_S'
  | 'AVG_WATCH_S';

export type SocialMetricGap =
  | 'NOT_SUPPORTED'
  | 'MISSING_PERMISSION'
  | 'RECONNECT'
  | 'DISCONNECTED'
  | 'NO_ACCOUNT'
  | 'NOT_CONFIGURED'
  | 'API_NOT_ENABLED'
  | 'API_VERSION'
  | 'ACCESS_LEVEL'
  | 'TOO_OLD'
  | 'NOT_ENOUGH_DATA'
  | 'NOT_YET'
  | 'RATE_LIMITED'
  | 'POST_NOT_FOUND'
  | 'NO_POST_ID'
  | 'UNAVAILABLE';

/** One figure: its value, or why there is none. */
export interface SocialCampaignFigure {
  metric: SocialMetric;
  value: number | null;
  gap: SocialMetricGap | null;
  /** In plain words; empty when the value is there. */
  why: string;
  /** How many of the posts, or of an account's days, it was read from. */
  posts: number;
}

/** One of a campaign's posts, as Publishing has it. */
export interface SocialCampaignPost extends SocialScheduledPost {
  reel_project_id: string | null;
  pod_id: string | null;
}

export interface SocialCampaignContent {
  goal: string;
  account_ids: string[];
  needs_approval: boolean;
  /** Its posts in order, each with a time of its own or none. */
  plan: { post_id: string; scheduled_at: string | null }[];
  posts: SocialCampaignPost[];
}

/** A campaign as the wizard opens it, and as its Content tab shows it. */
export interface SocialCampaignSource extends CampaignSource {
  social: SocialCampaignContent | null;
}

export interface SocialCampaignPostInput {
  /** Set to change a post of this campaign; left out, it is a new one. */
  id?: string;
  text: string;
  media: SocialPostMedia[];
  post_type: SocialPostType;
  first_comment: string;
  collaborators: string[];
  scheduled_at: string | null;
  /** What it was made from. A saved post keeps what it has when these are left out. */
  idea_id?: string;
  reel_project_id?: string;
  pod_id?: string;
}

export interface SocialCampaignInput {
  id?: string;
  channel: SocialChannel;
  name: string;
  description: string;
  goal: string;
  account_ids: string[];
  posts: SocialCampaignPostInput[];
  needs_approval: boolean;
  schedule: CampaignScheduleInput;
}

/** Something to put right on a network, and the accounts it is about. */
export interface SocialCampaignFix {
  gap: SocialMetricGap;
  why: string;
  accounts: string[];
}

export interface SocialCampaignNetwork {
  channel: SocialChannel;
  /** The Tech portal's category of its app. */
  category: string;
  missing: SocialCampaignFix[];
}

export interface SocialCampaignPostInsights {
  post_id: string;
  account_id: string;
  account_name: string;
  text: string;
  permalink: string;
  published_at: string;
  /** When the network was last asked and still had it. */
  last_seen_at: string | null;
  /** When it was found to be gone from the network; null while it is up, or nobody knows. */
  deleted_at: string | null;
  deletion_acknowledged_at: string | null;
  /** Percent. */
  engagement_rate: number | null;
  figures: SocialCampaignFigure[];
}

/** What one day added; a figure is null on a day the network was not heard from. */
export interface SocialCampaignTrendPoint {
  day: string;
  views: number | null;
  reach: number | null;
  engagement: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  clicks: number;
  visitors: number;
  followers: number | null;
}

export interface SocialCampaignLink {
  short_link_id: string;
  url: string;
  short_url: string;
  clicks: number;
  people: number;
  signups: number;
  pod_views: number;
  checkouts: number;
  bookings: number;
  payments: number;
  revenue: number;
  last_at: string | null;
}

export interface SocialCampaignAccount {
  account_id: string;
  name: string;
  handle: string;
  /** Null once it is no longer connected. */
  status: SocialAccountStatus | null;
  followers: number | null;
  followers_at_launch: number | null;
  followers_gained: number | null;
  figures: SocialCampaignFigure[];
}

export interface SocialCampaignInsights {
  id: string;
  channel: SocialChannel;
  read_at: string | null;
  reading: boolean;
  next_read_at: string | null;
  /** Percent. */
  engagement_rate: number | null;
  figures: SocialCampaignFigure[];
  posts: SocialCampaignPostInsights[];
  trend: SocialCampaignTrendPoint[];
  links: SocialCampaignLink[];
  link_totals: { clicks: number; people: number; conversions: number; revenue: number; read_at: string | null };
  accounts: SocialCampaignAccount[];
  sentiment: SocialSentimentSummary;
}

/** One campaign as it was written: for its page's Content tab, and for the wizard. Never cached, so an edit opens on what is stored. */
export const SOCIAL_CAMPAIGN = gql`
  query SocialCampaign($channel: CampaignChannel!, $id: ID!) {
    campaignDetail(channel: $channel, id: $id) {
      campaign {
        id
        name
        description
        state
        scheduled_at
      }
      social {
        goal
        account_ids
        needs_approval
        plan {
          post_id
          scheduled_at
        }
        posts {
          ...SocialScheduledPostFields
          reel_project_id
          pod_id
        }
      }
    }
  }
  ${SCHEDULED_POST_FIELDS}
`;

export const SAVE_SOCIAL_CAMPAIGN = gql`
  mutation SaveSocialCampaign($input: SocialCampaignInput!) {
    saveSocialCampaign(input: $input) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

/** What has to be put right on each network. */
export const SOCIAL_CAMPAIGN_NETWORKS = gql`
  query SocialCampaignNetworks {
    socialCampaignNetworks {
      channel
      category
      missing {
        gap
        why
        accounts
      }
    }
  }
`;

export const SOCIAL_FIGURE_FIELDS = gql`
  fragment SocialCampaignFigureFields on SocialCampaignFigure {
    metric
    value
    gap
    why
    posts
  }
`;

const SOCIAL_INSIGHTS_FIELDS = gql`
  fragment SocialCampaignInsightsFields on SocialCampaignInsights {
    id
    channel
    read_at
    reading
    next_read_at
    engagement_rate
    figures {
      ...SocialCampaignFigureFields
    }
    posts {
      post_id
      account_id
      account_name
      text
      permalink
      published_at
      last_seen_at
      deleted_at
      deletion_acknowledged_at
      engagement_rate
      figures {
        ...SocialCampaignFigureFields
      }
    }
    trend {
      day
      views
      reach
      engagement
      likes
      comments
      shares
      saves
      clicks
      visitors
      followers
    }
    links {
      short_link_id
      url
      short_url
      clicks
      people
      signups
      pod_views
      checkouts
      bookings
      payments
      revenue
      last_at
    }
    link_totals {
      clicks
      people
      conversions
      revenue
      read_at
    }
    accounts {
      account_id
      name
      handle
      status
      followers
      followers_at_launch
      followers_gained
      figures {
        ...SocialCampaignFigureFields
      }
    }
    sentiment {
      positive
      neutral
      negative
      flagged
      pending
    }
  }
  ${SOCIAL_FIGURE_FIELDS}
`;

export const SOCIAL_CAMPAIGN_INSIGHTS = gql`
  query SocialCampaignInsights($channel: CampaignChannel!, $id: ID!) {
    socialCampaignInsights(channel: $channel, id: $id) {
      ...SocialCampaignInsightsFields
    }
  }
  ${SOCIAL_INSIGHTS_FIELDS}
`;

/** Asks the network now. */
export const REFRESH_SOCIAL_CAMPAIGN_INSIGHTS = gql`
  mutation RefreshSocialCampaignInsights($id: ID!) {
    refreshSocialCampaignInsights(id: $id) {
      ...SocialCampaignInsightsFields
    }
  }
  ${SOCIAL_INSIGHTS_FIELDS}
`;

/** Posts that were taken down on a network and not acknowledged, for the sidebar. */
export interface SocialCampaignDeleted {
  channel: SocialChannel;
  count: number;
}

export const SOCIAL_CAMPAIGN_DELETED = gql`
  query SocialCampaignDeletedPosts {
    socialCampaignDeletedPosts {
      channel
      count
    }
  }
`;

/** Somebody has seen which posts are gone: the sidebar stops counting them. */
export const ACKNOWLEDGE_SOCIAL_CAMPAIGN_DELETIONS = gql`
  mutation AcknowledgeSocialCampaignDeletions($id: ID!) {
    acknowledgeSocialCampaignDeletions(id: $id) {
      ...SocialCampaignInsightsFields
    }
  }
  ${SOCIAL_INSIGHTS_FIELDS}
`;

/** The sidebar's Mark all as seen: every deleted post of one network's campaigns; how many were counted comes back. */
export const ACKNOWLEDGE_SOCIAL_CHANNEL_DELETIONS = gql`
  mutation AcknowledgeSocialChannelDeletions($channel: CampaignChannel!) {
    acknowledgeSocialChannelDeletions(channel: $channel)
  }
`;

/** A reel a post can be made from. */
export interface ReelChoice {
  id: string;
  name: string;
  updated_at: string | null;
}

export const SOCIAL_REELS = gql`
  query SocialCampaignReels {
    reelProjects {
      id
      name
      updated_at
    }
  }
`;

/** What was written for a reel, network by network. */
export interface ReelSource {
  id: string;
  name: string;
  variants: { platform: SocialChannel; caption: string; hashtags: string[] }[];
}

export const SOCIAL_REEL = gql`
  query SocialCampaignReel($id: ID!) {
    reelProject(id: $id) {
      id
      name
      variants {
        platform
        caption
        hashtags
      }
    }
  }
`;

/** A pod's banners and words, made without promoting it. */
export interface PodSource {
  pod_id: string;
  pod_url: string;
  slides: { url: string }[];
  collaborators: string[];
  caption: string;
  hashtags: string[];
}

export const SOCIAL_POD_POST = gql`
  mutation SocialCampaignPodPost($pod_id: ID!) {
    previewPodPromo(pod_id: $pod_id) {
      pod_id
      pod_url
      slides {
        kind
        url
      }
      collaborators
      caption
      hashtags
    }
  }
`;
