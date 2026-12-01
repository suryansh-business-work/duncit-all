import { gql } from '@apollo/client';
import {
  CAMPAIGN_EVENT_FIELDS,
  PERSON_CAMPAIGN_PAGE_FIELDS,
  PERSON_CAMPAIGN_SUMMARY_FIELDS,
  type CampaignHistorySource,
} from '@duncit/campaign-history';

/** One page of the marketing campaigns an account was part of, newest first. */
export const USER_CAMPAIGNS = gql`
  query AdminUserCampaigns($user_id: ID!, $channels: [CampaignChannel!], $query: TableQueryInput) {
    campaigns: userCampaigns(user_id: $user_id, channels: $channels, query: $query) { ${PERSON_CAMPAIGN_PAGE_FIELDS} }
  }
`;

/** An account's campaigns in a few figures. */
export const USER_CAMPAIGN_SUMMARY = gql`
  query AdminUserCampaignSummary($user_id: ID!) {
    summary: userCampaignSummary(user_id: $user_id) { ${PERSON_CAMPAIGN_SUMMARY_FIELDS} }
  }
`;

/** Everything an account did with one campaign. */
export const USER_CAMPAIGN_EVENTS = gql`
  query AdminUserCampaignEvents($user_id: ID!, $recipient_id: ID!) {
    events: userCampaignEvents(user_id: $user_id, recipient_id: $recipient_id) { ${CAMPAIGN_EVENT_FIELDS} }
  }
`;

/** The campaigns of one Duncit account. */
export const userCampaignSource = (userId: string): CampaignHistorySource => ({
  campaigns: USER_CAMPAIGNS,
  summary: USER_CAMPAIGN_SUMMARY,
  events: USER_CAMPAIGN_EVENTS,
  person: { user_id: userId },
});
