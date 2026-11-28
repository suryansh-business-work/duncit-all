import { gql } from '@apollo/client';

/**
 * One request for the whole page: the dashboard's own read, and the daily
 * series of the Analytics › Overview read for the trend chart (only the two
 * fields it draws). `$trend` carries no `platforms`, so it is cached apart from
 * the Analytics page's fuller read of the same days rather than overwriting it.
 */
export const MARKETING_DASHBOARD = gql`
  query MarketingDashboard($days: Int, $trend: MarketingAnalyticsInput!) {
    marketingAnalyticsOverview(input: $trend) {
      window {
        days
      }
      daily {
        engagement
        new_leads
        clicks
      }
    }
    marketingDashboard(days: $days) {
      days
      links {
        total_clicks
        unique_visitors
        conversions
        revenue
        conversion_rate
        active
        total
        daily {
          date
          count
        }
        platforms {
          label
          count
        }
        countries {
          label
          count
        }
        top {
          id
          label
          code
          clicks
          revenue
        }
      }
      campaigns {
        sent
        scheduled
        failed
        recipients
        opens
        clicks
        open_rate
        click_rate
        recent {
          campaign_id
          name
          sent_at
          recipient_count
          open_count
          click_count
          open_rate
        }
      }
      audience {
        lists
      }
      ads {
        live
        pending
      }
      social {
        connected
        attention
        posts
        engagement
        views
        by_platform {
          label
          count
        }
        published
        upcoming
        failed
      }
      leads {
        found
        qualified
        qualified_score
        by_status {
          label
          count
        }
      }
      runs {
        awaiting_approval
        running
        completed
        failed
        spend
      }
      inbox {
        open
        flagged
        unassigned
        mine
        open_dms
      }
    }
  }
`;

export interface DashboardPoint {
  label: string;
  count: number;
}

export interface DashboardTopLink {
  id: string;
  label: string;
  code: string;
  clicks: number;
  revenue: number;
}

export interface DashboardRecentCampaign {
  campaign_id: string;
  name: string;
  sent_at?: string | null;
  recipient_count: number;
  open_count: number;
  click_count: number;
  open_rate: number;
}

export interface MarketingDashboard {
  days: number;
  links: {
    total_clicks: number;
    unique_visitors: number;
    conversions: number;
    revenue: number;
    conversion_rate: number;
    active: number;
    total: number;
    daily: { date: string; count: number }[];
    platforms: DashboardPoint[];
    countries: DashboardPoint[];
    top: DashboardTopLink[];
  };
  campaigns: {
    sent: number;
    scheduled: number;
    failed: number;
    recipients: number;
    opens: number;
    clicks: number;
    open_rate: number;
    click_rate: number;
    recent: DashboardRecentCampaign[];
  };
  audience: { lists: number };
  ads: { live: number; pending: number };
  social: {
    connected: number;
    attention: number;
    posts: number;
    engagement: number;
    views: number;
    by_platform: DashboardPoint[];
    published: number;
    upcoming: number;
    failed: number;
  };
  leads: { found: number; qualified: number; qualified_score: number; by_status: DashboardPoint[] };
  runs: { awaiting_approval: number; running: number; completed: number; failed: number; spend: number };
  /** Standing, and "mine" is the person asking. */
  inbox: { open: number; flagged: number; unassigned: number; mine: number; open_dms: number };
}

/** The Analytics › Overview series the trend chart draws: one value per day of `window.days`. */
export interface DashboardTrend {
  window: { days: string[] };
  daily: { engagement: number[]; new_leads: number[]; clicks: number[] };
}

export interface MarketingDashboardData {
  marketingDashboard: MarketingDashboard;
  marketingAnalyticsOverview: DashboardTrend;
}
