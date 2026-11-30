import type { DocumentNode } from '@apollo/client';

/**
 * What a person's page asks the server. An account and a CRM lead have queries of their own, with
 * their own permissions, so each console writes its documents with the selections below; every
 * selection is brace-balanced on its own, and the document that interpolates it owns the braces
 * it opens.
 */

/** A person's row in a campaign. */
export const CAMPAIGN_RECIPIENT_FIELDS = `
  id
  person_type
  address
  status
  reason_code
  reason
  sent_at
  delivered_at
  opened_at
  open_count
  clicked_at
  click_count
  replied_at
  dismissed_at
  unsubscribed_at
  conversions
  revenue
  cost
  created_at
`;

/** One page of a person's campaigns (`PersonCampaignPage`). */
export const PERSON_CAMPAIGN_PAGE_FIELDS = `
  total
  page
  page_size
  rows {
    id
    channel
    campaign_id
    title
    campaign {
      id
      description
      state
      audience { kind name }
      scheduled_at
      started_at
      sent_at
      ends_at
      created_by
      error
      stats { currency }
    }
    recipient { ${CAMPAIGN_RECIPIENT_FIELDS} }
  }
`;

/** A person's campaigns in a few figures (`PersonCampaignSummary`). */
export const PERSON_CAMPAIGN_SUMMARY_FIELDS = `
  campaigns
  sent
  opened
  clicked
  unsubscribed
  conversions
  revenue
  last_at
  by_channel { channel count }
`;

/** One thing they did with a campaign (`CampaignEvent`). */
export const CAMPAIGN_EVENT_FIELDS = `
  id
  kind
  source
  at
  url
  platform
  device_type
  os
  browser
  country
  region
  city
`;

/** Whose campaigns a screen shows: the queries to ask, and who they are asked about. */
export interface CampaignHistorySource {
  /** Takes `channels` and `query` besides the person, and answers a page as `campaigns`. */
  campaigns: DocumentNode;
  /** Answers the figures as `summary`. */
  summary: DocumentNode;
  /** Takes `recipient_id` besides the person, and answers what they did as `events`. */
  events: DocumentNode;
  /** The variables that say who, e.g. `{ user_id }`. */
  person: Readonly<Record<string, string>>;
}
