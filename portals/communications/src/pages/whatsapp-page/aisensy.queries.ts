import { gql } from '@apollo/client';

/**
 * AiSensy's catalogue and the two writes the Marketing console makes as well:
 * its WhatsApp campaigns mount this console's own pickers and forms. They are
 * a file of their own so that its MCP connector can be checked against exactly
 * what it sends.
 */

/**
 * The AiSensy side, read live through its Project API — campaigns and their
 * templates in one round trip. One query rather than one per section, because
 * the campaign form needs both together: a campaign names its template, and the
 * template says how many params a send must fill.
 */
export const AISENSY_CATALOGUE = gql`
  query AisensyCatalogue {
    aisensyProjectConfigured
    aisensyCampaigns {
      name
      status
      template_name
      type
      media_url
      media_filename
    }
    aisensyTemplates {
      id
      name
      status
      category
      language
      body
      param_count
      header
      header_format
      needs_media
      footer
      buttons
      cta_buttons {
        type
        text
        url
        url_param
      }
    }
  }
`;

export const CREATE_AISENSY_TEMPLATE = gql`
  mutation CreateAisensyTemplate($input: CreateAisensyTemplateInput!) {
    createAisensyTemplate(input: $input) {
      name
      status
      reason
    }
  }
`;

export const CREATE_AISENSY_CAMPAIGN = gql`
  mutation CreateAisensyCampaign($input: CreateAisensyCampaignInput!) {
    createAisensyCampaign(input: $input) {
      name
      status
      template_name
    }
  }
`;
