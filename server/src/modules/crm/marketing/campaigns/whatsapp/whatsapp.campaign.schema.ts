export const campaignWhatsappTypeDefs = /* GraphQL */ `
  type WhatsappCampaignButton {
    "Where the button sits on the template, counting from zero."
    index: Int!
    "What fills its link, when the button is not one of ours."
    value: String!
    "The page a button of ours opens. Its link is then each person's own, so every press is known."
    url: String!
  }

  input WhatsappCampaignButtonInput {
    index: Int!
    value: String
    url: String
  }

  type CampaignContact {
    name: String!
    extension: String!
    number: String!
  }

  "One reason messages were refused, and how many were."
  type WhatsappCampaignFailure {
    "WhatsApp's own error code, when it is one with a known meaning; empty otherwise."
    code: String!
    "In the words it was refused with."
    reason: String!
    count: Int!
  }

  type WhatsappCampaignContent {
    wa_campaign_name: String!
    template_name: String!
    template_category: String!
    template_params: [String!]!
    "People with no name on record get it too, filed under their number."
    include_unnamed: Boolean!
    media: AisensyMedia
    buttons: [WhatsappCampaignButton!]!
    "What one message costs, frozen when it launched."
    msg_rate: Float!
    "What the AiSensy wallet held when it started; null when it could not be read."
    wallet_before: Float
    "What AiSensy billed for its delivered messages, by the country each went to; null until it has said, when the campaign's cost is an estimate at msg_rate."
    billed_cost: Float
    "How many delivered messages that bill covers."
    billed_messages: Int!
    "When AiSensy was last asked what it billed."
    billed_at: String
    "Why messages failed, the most common first."
    failures: [WhatsappCampaignFailure!]!
    "Days between runs; 0 sends once."
    repeat_every_days: Int!
    "Shared by every run of one repeating campaign."
    series_id: String!
    ignore_quiet: Boolean!
    "Whether AiSensy can be asked what happened to its messages."
    tracked: Boolean!
    "When it was last asked."
    synced_at: String
    sync_error: String!
    audience: CampaignAudienceChoice!
    people: [ID!]!
    numbers: [CampaignContact!]!
  }

  extend type CampaignDetail {
    whatsapp: WhatsappCampaignContent
  }

  "The AiSensy wallet and number, read live."
  type WhatsappWallet {
    "Whether the Tech portal holds the AiSensy Project ID and Project API Key."
    configured: Boolean!
    balance: Float!
    currency: String!
    "The messaging limit as tier_source writes it, e.g. TIER_2K. It is the business portfolio's, shared by all its numbers."
    tier: String!
    "Who named the tier: META (live), META_WEBHOOK (last reported), AISENSY, or empty when nobody did."
    tier_source: String!
    "Unique recipients per rolling 24h, shared across the business portfolio; null unless daily_limit_state is LIMITED."
    daily_limit: Int
    "LIMITED, UNLIMITED, NOT_SET (nothing was sent yet) or UNKNOWN (the tier is not one Meta documents)."
    daily_limit_state: String!
    "GREEN, YELLOW, RED or UNKNOWN."
    quality: String!
    status: String!
    plan: String!
    plan_renews_on: String!
    active_users: Float!
    active_users_quota: Float!
    number: String!
    name: String!
    "At or below the amount Campaign Settings warns at."
    low: Boolean!
    low_at: Float!
    checked_at: String!
    "Why it could not be read: NOT_CONFIGURED, or what AiSensy said. Empty when it could."
    error: String!
  }

  "What a WhatsApp campaign is about to cost, against the wallet."
  type WhatsappEstimate {
    template_name: String!
    "MARKETING, UTILITY, AUTHENTICATION or SERVICE; empty when AiSensy could not say."
    category: String!
    messages: Int!
    "Per message, with what is charged on top of Meta's rate."
    rate: Float!
    subtotal: Float!
    tax_percent: Float!
    tax: Float!
    total: Float!
    currency: String!
    wallet: WhatsappWallet!
    "Whether the wallet covers it; null when the wallet could not be read."
    enough: Boolean
    balance_after: Float
    "More people than the business portfolio may write to in 24 hours. Nothing is capped: WhatsApp refuses the rest."
    over_daily_limit: Boolean!
  }

  "What one kind of message was really billed at lately, read from AiSensy."
  type WhatsappObservedRate {
    category: String!
    messages: Float!
    spent: Float!
    per_message: Float!
  }

  "What each kind of WhatsApp message costs, and how that was learned."
  type WhatsappRates {
    marketing_per_msg: Float!
    utility_per_msg: Float!
    authentication_per_msg: Float!
    service_per_msg: Float!
    "Charged on top of Meta's rate for every paid message."
    platform_fee_per_msg: Float!
    "Added to a campaign's estimate."
    tax_percent: Float!
    currency_symbol: String!
    "The most marketing messages one number may get in 7 days; 0 is no limit."
    marketing_weekly_cap: Int!
    "MANUAL, or AISENSY when they were read from its bills."
    source: String!
    updated_at: String
  }

  "Every field is optional: one left out keeps its value."
  input WhatsappRatesInput {
    marketing_per_msg: Float
    utility_per_msg: Float
    authentication_per_msg: Float
    service_per_msg: Float
    platform_fee_per_msg: Float
    tax_percent: Float
    currency_symbol: String
    marketing_weekly_cap: Int
  }

  input WhatsappCampaignInput {
    "Set to change a saved campaign that has not started."
    id: ID
    name: String!
    description: String
    audience: CampaignAudienceInput!
    "The AiSensy campaign whose template is sent."
    wa_campaign_name: String
    "In order. May use {{first_name}}, {{last_name}}, {{full_name}}, {{city}}, {{state}}, {{area}} and {{record_name}}, or {{first_name|there}} with what to say to somebody with none; an address in one becomes each person's own."
    template_params: [String!]
    "Send to people with no name on record too. Left out or false, they are not written to."
    include_unnamed: Boolean
    media: AisensyMediaInput
    buttons: [WhatsappCampaignButtonInput!]
    "Days between runs, 0 to 90, for a saved audience only."
    repeat_every_days: Int
    "Send inside quiet hours too."
    ignore_quiet: Boolean
    schedule: CampaignScheduleInput!
  }

  "One message, and the number it goes to."
  input WhatsappTestInput {
    "The AiSensy campaign whose template is sent. It has to be live, and its template approved."
    wa_campaign_name: String!
    "In order, as in WhatsappCampaignInput. A variable is filled with a sample."
    template_params: [String!]
    media: AisensyMediaInput
    buttons: [WhatsappCampaignButtonInput!]
    to: CampaignContactInput!
    "Fill it as for somebody with no name on record, to see its fallbacks."
    as_unnamed: Boolean
  }

  extend type Query {
    "What is left in the AiSensy wallet, with the number's daily limit and quality. fresh reads it again instead of the last minute's answer."
    whatsappWallet(fresh: Boolean): WhatsappWallet!
    "What sending this many messages of an AiSensy campaign's template would cost, against the wallet."
    whatsappEstimate(wa_campaign_name: String!, messages: Int!): WhatsappEstimate!
    "What each kind of WhatsApp message costs, as the settings hold it."
    whatsappRates: WhatsappRates!
    "What each kind of message was really billed at in the last days, read from AiSensy. Nothing is changed."
    whatsappObservedRates(days: Int): [WhatsappObservedRate!]!
    "Where a template's button must point for its presses to be known per person."
    whatsappTrackedBase: String!
  }

  extend type Mutation {
    "Save a WhatsApp campaign, and start it now, schedule it or keep it as a draft. Starting is refused when the wallet cannot pay for it, unless the settings allow it."
    saveWhatsappCampaign(input: WhatsappCampaignInput!): Campaign!
    "Send one message to one number to see it first, as a campaign would send it, with sample names. It is paid for like any other message; its links open their pages, and nothing is tracked or started."
    sendWhatsappCampaignTest(input: WhatsappTestInput!): Boolean!
    "Change what WhatsApp messages cost. Past campaigns keep what they cost."
    updateWhatsappRates(input: WhatsappRatesInput!): WhatsappRates!
    "Set the rates to what AiSensy really billed in the last days. A kind nothing was sent of keeps its rate."
    applyObservedWhatsappRates(days: Int): WhatsappRates!
    "Read from AiSensy now what happened to a WhatsApp campaign's messages."
    syncWhatsappCampaign(id: ID!): Campaign!
  }
`;
