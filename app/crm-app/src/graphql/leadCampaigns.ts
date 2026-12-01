import { gql } from '@/generated/graphql';

/**
 * The Campaigns tab of a lead and of a WhatsApp lead: the marketing campaigns
 * the person was part of — the operations the CRM portal's tab runs, asking
 * for the same fields. What they did with one is read when it is opened.
 */
export const CrmAppLeadCampaignsDocument = gql(`
  query CrmAppLeadCampaigns($lead_type: AudienceLeadType!, $lead_id: ID!, $channels: [CampaignChannel!], $query: TableQueryInput) {
    leadCampaigns(lead_type: $lead_type, lead_id: $lead_id, channels: $channels, query: $query) {
      total
      rows {
        id channel campaign_id title
        campaign {
          id description state
          audience { kind name }
          scheduled_at started_at sent_at ends_at created_by error
          stats { currency }
        }
        recipient {
          id person_type address status reason_code reason
          sent_at delivered_at opened_at open_count clicked_at click_count
          replied_at dismissed_at unsubscribed_at conversions revenue cost created_at
        }
      }
    }
  }
`);

export const CrmAppLeadCampaignSummaryDocument = gql(`
  query CrmAppLeadCampaignSummary($lead_type: AudienceLeadType!, $lead_id: ID!) {
    leadCampaignSummary(lead_type: $lead_type, lead_id: $lead_id) {
      campaigns sent opened clicked unsubscribed conversions revenue last_at
      by_channel { channel count }
    }
  }
`);

export const CrmAppLeadCampaignEventsDocument = gql(`
  query CrmAppLeadCampaignEvents($lead_type: AudienceLeadType!, $lead_id: ID!, $recipient_id: ID!) {
    leadCampaignEvents(lead_type: $lead_type, lead_id: $lead_id, recipient_id: $recipient_id) {
      id kind source at url platform device_type os browser country region city
    }
  }
`);
