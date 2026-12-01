import { gql } from '@apollo/client';
import { CAMPAIGN_FIELDS, type CampaignAudienceChoice, type CampaignAudienceInput, type CampaignScheduleInput } from '../queries';
import type { CampaignSource } from '../wizard/CampaignWizardPage';

/** Email campaigns: what they say, and writing, looking at and trying one. */

export type EmailBodyMode = 'MJML' | 'RICH' | 'TEXT';

export interface EmailCampaignContent {
  subject: string;
  preheader: string;
  reply_to: string;
  body_mode: EmailBodyMode;
  /** What was typed, in its own mode. */
  body: string;
  /** The email as it was sent; empty until it is. */
  html: string;
  ignore_quiet: boolean;
  audience: CampaignAudienceChoice;
}

export interface EmailPreviewInput {
  subject: string;
  preheader: string;
  body_mode: EmailBodyMode;
  body: string;
  reply_to: string;
}

export interface EmailCampaignInput extends EmailPreviewInput {
  id?: string;
  name: string;
  description: string;
  audience: CampaignAudienceInput;
  ignore_quiet: boolean;
  schedule: CampaignScheduleInput;
}

export interface EmailCampaignPreview {
  subject: string;
  html: string;
  errors: string[];
  variables: string[];
  /** Variables nothing fills: they would be sent as they are. */
  unknown_variables: string[];
  size_kb: number;
}

export interface CampaignVariable {
  name: string;
  sample: string;
}

/** A campaign as the wizard opens it. */
export interface EmailCampaignSource extends CampaignSource {
  email: EmailCampaignContent | null;
}

const EMAIL_CONTENT = gql`
  fragment EmailCampaignContentFields on EmailCampaignContent {
    subject
    preheader
    reply_to
    body_mode
    body
    html
    ignore_quiet
    audience {
      kind
      list_id
      exclude_list_ids
      removed
      forced
    }
  }
`;

/** One email campaign as it was written: for its page's Content tab, and for the wizard. Never cached, so an edit opens on what is stored. */
export const EMAIL_CAMPAIGN = gql`
  query EmailCampaign($id: ID!) {
    campaignDetail(channel: EMAIL, id: $id) {
      campaign {
        id
        name
        description
        state
        scheduled_at
      }
      email {
        ...EmailCampaignContentFields
      }
    }
  }
  ${EMAIL_CONTENT}
`;

export const SAVE_EMAIL_CAMPAIGN = gql`
  mutation SaveEmailCampaign($input: EmailCampaignInput!) {
    saveEmailCampaign(input: $input) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const SEND_EMAIL_CAMPAIGN_TEST = gql`
  mutation SendEmailCampaignTest($input: EmailPreviewInput!, $to: [String!]) {
    sendEmailCampaignTest(input: $input, to: $to)
  }
`;

export const PREVIEW_EMAIL_CAMPAIGN = gql`
  query PreviewEmailCampaign($input: EmailPreviewInput!) {
    previewEmailCampaign(input: $input) {
      subject
      html
      errors
      variables
      unknown_variables
      size_kb
    }
  }
`;

export const EMAIL_CAMPAIGN_VARIABLES = gql`
  query EmailCampaignVariables {
    emailCampaignVariables {
      name
      sample
    }
  }
`;
