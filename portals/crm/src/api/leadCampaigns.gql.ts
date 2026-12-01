import { gql } from '@apollo/client';
import {
  CAMPAIGN_EVENT_FIELDS,
  PERSON_CAMPAIGN_PAGE_FIELDS,
  PERSON_CAMPAIGN_SUMMARY_FIELDS,
  type CampaignHistorySource,
} from '@duncit/campaign-history';
import type { CampaignLeadType } from '@duncit/utils';

/** One page of the marketing campaigns a lead was part of, newest first. */
export const LEAD_CAMPAIGNS = gql`
  query LeadCampaigns($lead_type: AudienceLeadType!, $lead_id: ID!, $channels: [CampaignChannel!], $query: TableQueryInput) {
    campaigns: leadCampaigns(lead_type: $lead_type, lead_id: $lead_id, channels: $channels, query: $query) { ${PERSON_CAMPAIGN_PAGE_FIELDS} }
  }
`;

/** A lead's campaigns in a few figures. */
export const LEAD_CAMPAIGN_SUMMARY = gql`
  query LeadCampaignSummary($lead_type: AudienceLeadType!, $lead_id: ID!) {
    summary: leadCampaignSummary(lead_type: $lead_type, lead_id: $lead_id) { ${PERSON_CAMPAIGN_SUMMARY_FIELDS} }
  }
`;

/** Everything a lead did with one campaign. */
export const LEAD_CAMPAIGN_EVENTS = gql`
  query LeadCampaignEvents($lead_type: AudienceLeadType!, $lead_id: ID!, $recipient_id: ID!) {
    events: leadCampaignEvents(lead_type: $lead_type, lead_id: $lead_id, recipient_id: $recipient_id) { ${CAMPAIGN_EVENT_FIELDS} }
  }
`;

/** A lead's campaigns, whichever kind of lead it is. */
export const leadCampaignSource = (leadType: CampaignLeadType, leadId: string): CampaignHistorySource => ({
  campaigns: LEAD_CAMPAIGNS,
  summary: LEAD_CAMPAIGN_SUMMARY,
  events: LEAD_CAMPAIGN_EVENTS,
  person: { lead_type: leadType, lead_id: leadId },
});
