import gql from 'graphql-tag';

/**
 * Two audiences, one module.
 *
 * The ADMIN half is the console: every scenario Duncit can send, joined against
 * what AiSensy actually holds, with a switch per row and one global switch. The
 * USER half is the person's own opt-out, shaped exactly like
 * `MailPreference` so mWeb and the native app can be twins of the screens they
 * already ship (rule 27).
 *
 * Category LABELS are never sent — the server ships keys and both clients
 * localize them (rule 38).
 */
export const waAutomationTypeDefs = gql`
  "One automatic WhatsApp message, and whether AiSensy can actually deliver it."
  type WaScenario {
    "Stable id. Stored on every log row, so renaming a campaign never orphans history."
    event_key: String!
    campaign: String!
    audience: String!
    "Our consent category — billing, reminder, feedback… not Meta's."
    category: String!
    "What makes it fire, in a sentence."
    fires: String!
    "One label per placeholder, in order."
    params: [String!]!
    enabled: Boolean!
    "False for a ticket, a refund or an account change — those cannot be switched off."
    can_disable: Boolean!
    campaign_status: String!
    template_name: String!
    template_status: String!
    "Meta's category, which decides the per-message rate."
    template_category: String!
    "How many values the live template expects."
    template_params: Int!
    "The live template's header kind — TEXT, IMAGE, VIDEO, FILE, or empty for none."
    template_header_format: String!
    "The header asset the CAMPAIGN carries. Non-empty means every send must supply one."
    media_url: String!
    "The admin's own header asset. It wins over the campaign's; reconcile never touches it."
    override_media_url: String!
    override_media_filename: String!
    "Whether the template's header is an image, video or document every send must carry."
    needs_media: Boolean!
    "For a scenario shipped with a template draft and no campaign yet: TEMPLATE (submit the draft to Meta) or CAMPAIGN (bind the approved template). Empty when there is nothing to press."
    provision_step: String!
    "Why this cannot send right now. Empty when it can."
    blocker: String!
  }

  type WaScenarioBoard {
    "The kill switch. Off by default — nothing sends until somebody turns it on."
    global_enabled: Boolean!
    """
    The platform default header asset: what every media-header scenario sends
    when neither the row nor its campaign carries one. Empty means unset — and
    with no campaign at AiSensy carrying an asset, unset means every one of
    those scenarios fails with "Media URL Missing".
    """
    default_media_url: String!
    default_media_filename: String!
    """
    The platform default header DOCUMENT, for the FILE-header templates one
    picture cannot stand in for — the payment and booking messages.
    """
    default_document_url: String!
    default_document_filename: String!
    "False when AiSensy could not be read; the rows still render without live state."
    catalogue_ok: Boolean!
    catalogue_error: String!
    rows: [WaScenario!]!
  }

  "One person's WhatsApp template messages, a page at a time."
  type WaMessageLogPage {
    rows: [WaMessageLogRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WaMessageLogRow {
    id: ID!
    event_key: String!
    campaign: String!
    category: String!
    audience: String!
    entity_id: String!
    recipient_user_id: ID
    destination: String!
    "SENDING, SENT, SKIPPED or FAILED."
    status: String!
    "Why it was skipped, or how it failed."
    reason: String!
    params: [String!]!
    """
    The header asset this message carried, as it went out. Blank on a text
    template — and blank on the send that came back "Media URL Missing", which
    is the failure it is here to make visible.
    """
    media_url: String!
    media_filename: String!
    submitted_message_id: String!
    template_category: String!
    msg_rate: Float!
    duration_ms: Int!
    created_at: String
  }

  "One switch on a person's own WhatsApp settings screen."
  type WaPreferenceCategory {
    category: String!
    required: Boolean!
    enabled: Boolean!
  }

  type WaPreference {
    destination: String!
    "False when there is no sendable number — the screen shows an 'add a number' state."
    reachable: Boolean!
    categories: [WaPreferenceCategory!]!
    updated_at: String
  }

  "One switch a number flipped — the row of the WhatsApp half of Mail Preferences."
  type WaPreferenceLog {
    id: ID!
    "The number, digits only, with its country code."
    destination: String!
    user_id: ID
    "The account behind the number, when there is one."
    user_name: String!
    category: String!
    "true = switched back on."
    enabled: Boolean!
    "The surface the change was made from. Empty on changes made before it was recorded."
    source: String!
    source_detail: String!
    "What the person did: SIGNUP, SETTINGS, SETTINGS_ALL, REPLY_KEYWORD or TEAM_RECORDED. Empty when not recorded."
    trigger: String!
    "Why, as a PreferenceOptOutReason key. Empty when they did not say."
    reason: String!
    reason_at: String
    "Marketing only: the words they said yes to. Empty on a no, or when not recorded."
    wording: String!
    "Fingerprint of those words."
    wording_version: String!
    created_at: String
  }

  type WaPreferenceLogTablePage {
    rows: [WaPreferenceLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One WhatsApp switch in full, with what the number receives now and everything else it changed."
  type WaPreferenceLogDetail {
    log: WaPreferenceLog!
    preference: WaPreference!
    "Newest first, up to 100 changes by the same number, this one included."
    history: [WaPreferenceLog!]!
  }

  "A template submitted to Meta. It comes back PENDING; Meta decides."
  type AisensyTemplateDraft {
    name: String!
    status: String!
    reason: String!
  }

  type AisensyCampaignDraft {
    name: String!
    status: String!
    template_name: String!
  }

  input CreateAisensyTemplateInput {
    "Unique template name — this is also what a campaign binds to."
    name: String!
    "UTILITY, MARKETING or AUTHENTICATION."
    category: String!
    "The full language NAME AiSensy expects — English, Hindi — never a code."
    language: String!
    "TEXT, or IMAGE / VIDEO / FILE for a media header."
    type: String!
    "The body, with its {{1}} placeholders."
    body: String!
    "The same body with sample values in place — Meta reviews against this."
    sample: String!
    header_text: String
    footer_text: String
  }

  input CreateAisensyCampaignInput {
    template_name: String!
    campaign_name: String!
  }

  "The platform default header assets, alone — for the Settings tab."
  type WaDefaultMedia {
    "The default IMAGE. Empty when no default is set."
    url: String!
    filename: String!
    "The default DOCUMENT, for a FILE header. Empty when no default is set."
    document_url: String!
    document_filename: String!
  }

  """
  Which platform default an asset is. One per header kind an operator can set:
  a single picture cannot stand in for a document header. There is no VIDEO —
  no template here carries a video header, and one would need an asset on its
  own scenario.
  """
  enum WaMediaKind {
    IMAGE
    DOCUMENT
  }

  extend type Query {
    "Every automatic message, its switch, and what AiSensy holds for it."
    whatsappScenarios: WaScenarioBoard!
    "One send attempt in full — the detail behind a row of the merged WhatsApp log."
    whatsappMessageLog(id: ID!): WaMessageLogRow
    "Every WhatsApp template message sent, skipped or failed for one person, newest first (Admin › Users › WhatsApp)."
    userWhatsappMessageLogs(user_id: ID!, query: TableQueryInput): WaMessageLogPage!
    "The default header assets every media-header scenario falls back to. Cheap: no AiSensy read."
    whatsappDefaultMedia: WaDefaultMedia!
    "The signed-in person's own WhatsApp switches."
    myWhatsappPreference: WaPreference!
    "Every WhatsApp opt-out and opt-in, newest first."
    whatsappPreferenceLogsTable(query: TableQueryInput): WaPreferenceLogTablePage!
    "One WhatsApp preference change in full. Null when it no longer exists."
    whatsappPreferenceLogDetail(id: ID!): WaPreferenceLogDetail
  }

  extend type Mutation {
    "Flip one scenario. Pass __global__ as the key for the kill switch."
    setWhatsappScenarioEnabled(event_key: String!, enabled: Boolean!): WaScenarioBoard!
    "Re-read AiSensy and cache each template's category, which sets the rate."
    reconcileWhatsappScenarios: WaScenarioBoard!
    "Create at AiSensy what a drafted scenario is missing: its template, or — once Meta approved it — its campaign. The row's provision_step says which."
    provisionWhatsappScenario(event_key: String!): WaScenarioBoard!
    "Set the admin's own header asset for one scenario. An empty url clears it. Reconcile never overwrites it."
    setWhatsappScenarioMedia(event_key: String!, url: String!, filename: String): WaScenarioBoard!
    "Set one of the platform default header assets — what a media-header scenario sends when neither it nor its campaign carries one. An empty url clears it."
    setWhatsappDefaultMedia(kind: WaMediaKind!, url: String!, filename: String): WaScenarioBoard!
    setMyWhatsappPreference(category: String!, enabled: Boolean!): WaPreference!
    setAllMyWhatsappPreferences(enabled: Boolean!): WaPreference!
    """
    Why the signed-in person just switched WhatsApp messages off. Attached to the
    opt-outs they made in the last half hour; false when there is none.
    """
    noteMyWhatsappOptOutReason(reason: PreferenceOptOutReason!): Boolean!
    "Submit a new WhatsApp template straight to AiSensy. Nothing is stored here."
    createAisensyTemplate(input: CreateAisensyTemplateInput!): AisensyTemplateDraft!
    "Bind an approved template to a campaign name, which is what a send addresses."
    createAisensyCampaign(input: CreateAisensyCampaignInput!): AisensyCampaignDraft!
    "Remove a template. There is no edit — replacing one means delete and resubmit."
    deleteAisensyTemplate(template_id: ID!): Boolean!
  }
`;
