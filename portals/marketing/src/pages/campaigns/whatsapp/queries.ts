import { gql } from '@apollo/client';
import { CAMPAIGN_FIELDS, type CampaignAudienceChoice, type CampaignAudienceInput, type CampaignContact, type CampaignScheduleInput } from '../queries';
import type { CampaignSource } from '../wizard/CampaignWizardPage';

/** WhatsApp campaigns: what they say, what they cost, and the AiSensy wallet they are paid out of. */

export interface WhatsappCampaignButton {
  /** Where the button sits on the template, counting from zero. */
  index: number;
  /** What fills its link, when the button is not one of ours. */
  value: string;
  /** The page a button of ours opens. */
  url: string;
}

export interface WhatsappMedia {
  url: string;
  filename: string;
}

/** One reason messages were refused, and how many were. */
export interface WhatsappCampaignFailure {
  /** WhatsApp's own error code, when its meaning is known; empty otherwise. */
  code: string;
  /** In the words it was refused with. */
  reason: string;
  count: number;
}

export interface WhatsappCampaignContent {
  wa_campaign_name: string;
  template_name: string;
  template_category: string;
  template_params: string[];
  /** People with no name on record get it too. */
  include_unnamed: boolean;
  media: WhatsappMedia | null;
  buttons: WhatsappCampaignButton[];
  /** What one message costs, frozen when it launched. */
  msg_rate: number;
  /** What the wallet held when it started; null when it could not be read. */
  wallet_before: number | null;
  /** What AiSensy billed for its delivered messages; null until it has said. */
  billed_cost: number | null;
  /** How many delivered messages that bill covers. */
  billed_messages: number;
  /** Why messages failed, the most common first. */
  failures: WhatsappCampaignFailure[];
  repeat_every_days: number;
  series_id: string;
  ignore_quiet: boolean;
  /** Whether AiSensy can be asked what happened to its messages, and how that went. */
  tracked: boolean;
  synced_at: string | null;
  sync_error: string;
  audience: CampaignAudienceChoice;
  people: string[];
  numbers: CampaignContact[];
}

/** A campaign as the wizard opens it. */
export interface WhatsappCampaignSource extends CampaignSource {
  whatsapp: WhatsappCampaignContent | null;
}

/** What a message says, whoever it goes to. */
export interface WhatsappMessageInput {
  wa_campaign_name: string;
  template_params: string[];
  media: WhatsappMedia | null;
  buttons: WhatsappCampaignButton[];
}

export interface WhatsappCampaignInput extends WhatsappMessageInput {
  id?: string;
  name: string;
  description: string;
  audience: CampaignAudienceInput;
  repeat_every_days: number;
  include_unnamed: boolean;
  ignore_quiet: boolean;
  schedule: CampaignScheduleInput;
}

/** The AiSensy wallet and number, read live. */
export interface WhatsappWallet {
  /** Whether the Tech portal holds the AiSensy Project ID and Project API Key. */
  configured: boolean;
  balance: number;
  currency: string;
  /** Meta's messaging limit of the business portfolio, as it was told, e.g. TIER_2K. */
  tier: string;
  /** Unique recipients per rolling 24h, shared across the business portfolio; null unless the state is LIMITED. */
  daily_limit: number | null;
  /** LIMITED, UNLIMITED, NOT_SET or UNKNOWN. */
  daily_limit_state: string;
  /** GREEN, YELLOW, RED or UNKNOWN. */
  quality: string;
  status: string;
  plan: string;
  plan_renews_on: string;
  active_users: number;
  active_users_quota: number;
  number: string;
  name: string;
  low: boolean;
  low_at: number;
  checked_at: string;
  /** Why it could not be read: NOT_CONFIGURED, or what AiSensy said. Empty when it could. */
  error: string;
}

/** What a campaign is about to cost, against the wallet. */
export interface WhatsappEstimate {
  template_name: string;
  /** Empty when AiSensy could not say. */
  category: string;
  messages: number;
  /** Per message, with what is charged on top of Meta's rate. */
  rate: number;
  subtotal: number;
  tax_percent: number;
  tax: number;
  total: number;
  currency: string;
  wallet: WhatsappWallet;
  /** Whether the wallet covers it; null when the wallet could not be read. */
  enough: boolean | null;
  balance_after: number | null;
  over_daily_limit: boolean;
}

/** What each kind of message costs, and how that was learned. */
export interface WhatsappRates {
  marketing_per_msg: number;
  utility_per_msg: number;
  authentication_per_msg: number;
  service_per_msg: number;
  platform_fee_per_msg: number;
  tax_percent: number;
  currency_symbol: string;
  marketing_weekly_cap: number;
  /** MANUAL, or AISENSY when they were read from its bills. */
  source: string;
  updated_at: string | null;
}

export type WhatsappRatesInput = Partial<Omit<WhatsappRates, 'source' | 'updated_at'>>;

/** What one kind of message was really billed at lately. */
export interface WhatsappObservedRate {
  category: string;
  messages: number;
  spent: number;
  per_message: number;
}

/** A variable a template's value may use. */
export interface WhatsappVariable {
  name: string;
  description: string;
}

const WALLET_FIELDS = gql`
  fragment WhatsappWalletFields on WhatsappWallet {
    configured
    balance
    currency
    tier
    daily_limit
    daily_limit_state
    quality
    status
    plan
    plan_renews_on
    active_users
    active_users_quota
    number
    name
    low
    low_at
    checked_at
    error
  }
`;

const RATES_FIELDS = gql`
  fragment WhatsappRatesFields on WhatsappRates {
    marketing_per_msg
    utility_per_msg
    authentication_per_msg
    service_per_msg
    platform_fee_per_msg
    tax_percent
    currency_symbol
    marketing_weekly_cap
    source
    updated_at
  }
`;

/** One WhatsApp campaign as it was written: for its own page, and for the wizard. Never cached, so an edit opens on what is stored. */
export const WHATSAPP_CAMPAIGN = gql`
  query WhatsappCampaign($id: ID!) {
    campaignDetail(channel: WHATSAPP, id: $id) {
      campaign {
        id
        name
        description
        state
        scheduled_at
      }
      whatsapp {
        wa_campaign_name
        template_name
        template_category
        template_params
        include_unnamed
        media {
          url
          filename
        }
        buttons {
          index
          value
          url
        }
        msg_rate
        wallet_before
        billed_cost
        billed_messages
        failures {
          code
          reason
          count
        }
        repeat_every_days
        series_id
        ignore_quiet
        tracked
        synced_at
        sync_error
        audience {
          kind
          list_id
          exclude_list_ids
          removed
          forced
        }
        people
        numbers {
          name
          extension
          number
        }
      }
    }
  }
`;

export const SAVE_WHATSAPP_CAMPAIGN = gql`
  mutation SaveWhatsappCampaign($input: WhatsappCampaignInput!) {
    saveWhatsappCampaign(input: $input) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

/** One real message to one number, as a campaign would send it. Nothing is tracked or started. */
export const SEND_WHATSAPP_CAMPAIGN_TEST = gql`
  mutation SendWhatsappCampaignTest($input: WhatsappTestInput!) {
    sendWhatsappCampaignTest(input: $input)
  }
`;

export const SYNC_WHATSAPP_CAMPAIGN = gql`
  mutation SyncWhatsappCampaign($id: ID!) {
    syncWhatsappCampaign(id: $id) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

export const WHATSAPP_ESTIMATE = gql`
  query WhatsappEstimate($wa_campaign_name: String!, $messages: Int!) {
    whatsappEstimate(wa_campaign_name: $wa_campaign_name, messages: $messages) {
      template_name
      category
      messages
      rate
      subtotal
      tax_percent
      tax
      total
      currency
      wallet {
        ...WhatsappWalletFields
      }
      enough
      balance_after
      over_daily_limit
    }
  }
  ${WALLET_FIELDS}
`;

/** fresh reads it from AiSensy again, instead of the last minute's answer. */
export const WHATSAPP_WALLET = gql`
  query WhatsappWallet($fresh: Boolean) {
    whatsappWallet(fresh: $fresh) {
      ...WhatsappWalletFields
    }
  }
  ${WALLET_FIELDS}
`;

export const WHATSAPP_RATES = gql`
  query WhatsappRates {
    whatsappRates {
      ...WhatsappRatesFields
    }
  }
  ${RATES_FIELDS}
`;

/** Asks AiSensy for every campaign sent lately, so it takes a while. */
export const UPDATE_WHATSAPP_RATES = gql`
  mutation UpdateWhatsappRates($input: WhatsappRatesInput!) {
    updateWhatsappRates(input: $input) {
      ...WhatsappRatesFields
    }
  }
  ${RATES_FIELDS}
`;

export const APPLY_OBSERVED_WHATSAPP_RATES = gql`
  mutation ApplyObservedWhatsappRates($days: Int) {
    applyObservedWhatsappRates(days: $days) {
      ...WhatsappRatesFields
    }
  }
  ${RATES_FIELDS}
`;

/** Where a template's button must point for its presses to be known per person. */
export const WHATSAPP_TRACKED_BASE = gql`
  query WhatsappTrackedBase {
    whatsappTrackedBase
  }
`;

/** Whether messages can be sent at all, and what a template's value may say about whoever reads it. */
export const WHATSAPP_MESSAGE_SETUP = gql`
  query WhatsappMessageSetup {
    waCampaignConfigured
    waCampaignVariables {
      name
      description
    }
  }
`;
