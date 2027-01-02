import gql from 'graphql-tag';
import { Kind } from 'graphql';
import { ENV_CATEGORIES } from './envEntry.model';

/**
 * The values are SPELLED OUT, not interpolated from ENV_CATEGORIES.
 *
 * They used to be interpolated, and it silently cost the whole module its
 * generated types: graphql-codegen's code-file loader plucks these template
 * literals WITHOUT evaluating them, so an interpolated enum body leaves a
 * document it cannot parse and every `Env*` type vanishes from
 * `@duncit/gql-types`. Nothing failed, because the committed copy predated the
 * interpolation — the next person to re-run codegen would simply have deleted
 * twenty types.
 *
 * The cost of spelling them out is drift, which is what the guard at the end of
 * this file is for: it reads the enum back out of the parsed document, so a
 * category added to the model and forgotten here throws the moment this module
 * is imported, and `check:schema` catches it rather than a request.
 */
export const envEntryTypeDefs = gql`
  enum EnvCategory {
    EMAIL
    IMAGEKIT
    PEXELS
    GOOGLE_OAUTH
    GOOGLE_MAPS
    TWILIO
    OPENAI
    GEMINI
    SERVAM
    WHISPER
    MEETING_WORKER
    RAZORPAY
    SHIPROCKET
    SLACK
    AISENSY
    TURN
    GITHUB
    GOOGLE_PLAY
    GOOGLE_DRIVE
    MSG91
    APPLE_SIGNIN
    APP_STORE_CONNECT
    SONARQUBE
    GODADDY
    CLOUDFLARE
    PRODUCT_DOMAINS
    SOCIAL_INSTAGRAM
    SOCIAL_FACEBOOK
    SOCIAL_THREADS
    SOCIAL_YOUTUBE
    SOCIAL_LINKEDIN
    SOCIAL_X
    TRUECALLER
    SERPER
    ANTHROPIC
    REMOTION
    PIXABAY
    JAMENDO
    MONGODB
    MCP_SERVER
    GMAIL
    APPLE_WALLET
    GOOGLE_WALLET
    GOOGLE_ANALYTICS
    VOBIZ
    SIGNOZ
    SANDBOX_KYC
    CASHFREE_KYC
    SUREPASS_KYC
    MOBILE_PUSH
  }

  type EnvConfigPair {
    key: String!
    value: String!
  }

  type EnvSecretFlag {
    key: String!
    present: Boolean!
  }

  "A category field definition so the UI can render the right inputs dynamically."
  type EnvFieldDef {
    name: String!
    label: String!
    "The app tab the Tech portal shows it under, e.g. Duncit CRM. Null for a field every app shares, shown above the tabs."
    tab: String
    secret: Boolean!
    "A secret that is never sent back once saved, not even here: secrets says whether it is set, and a new value replaces it."
    writeOnly: Boolean!
    number: Boolean!
    bool: Boolean!
    phone: Boolean!
    hint: String
    "Why the value is used — what stops working without it (env-registry.json)."
    description: String
    "The legacy env key the server resolves to this field, e.g. SMTP_HOST. Null when code reads the category directly."
    envKey: String
    "Repo files that read this field through its env key."
    usedIn: [String!]!
    "How the value is checked when it is saved."
    validation: EnvFieldValidation!
  }

  "A field's save-time check. type: text, url, hostname, email, phone, number, bool, json, pem, list or fingerprints."
  type EnvFieldValidation {
    type: String!
    "Must be filled when an entry is created."
    required: Boolean!
    min: Float
    max: Float
  }

  type EnvCategoryDef {
    category: EnvCategory!
    label: String!
    fields: [EnvFieldDef!]!
    "Link to where an operator obtains these credentials."
    docUrl: String
    "Link to the provider's API documentation, when there is one worth reading."
    apiDocsUrl: String
    "One line on what the keys power — the subtitle under the category title."
    description: String
    "Repo files that read the category directly (env-registry.json)."
    usedIn: [String!]!
    "The sidebar group this category sits in."
    groupKey: String!
    groupLabel: String!
    groupDescription: String
  }

  type EnvEntry {
    id: ID!
    name: String!
    category: EnvCategory!
    description: String
    is_default: Boolean!
    is_active: Boolean!
    assigned_portals: [String!]!
    config: [EnvConfigPair!]!
    secrets: [EnvSecretFlag!]!
    last_used_at: String
    last_tested_at: String
    last_test_ok: Boolean
    created_at: String
    updated_at: String
  }

  input EnvConfigPairInput {
    key: String!
    value: String!
  }

  input CreateEnvEntryInput {
    name: String!
    category: EnvCategory!
    description: String
    is_default: Boolean
    is_active: Boolean
    config: [EnvConfigPairInput!]
    assigned_portals: [String!]
  }

  input UpdateEnvEntryInput {
    name: String
    description: String
    is_default: Boolean
    is_active: Boolean
    config: [EnvConfigPairInput!]
    assigned_portals: [String!]
  }

  input EnvEntryFilter {
    category: EnvCategory
    is_active: Boolean
  }

  """
  One entry from an exported JSON file. There is no id: an export is moved
  BETWEEN environments, where ids mean nothing, so an entry is matched on the
  pair that names it — its category and its name.
  """
  input ImportEnvEntryInput {
    name: String!
    category: EnvCategory!
    description: String
    is_default: Boolean
    is_active: Boolean
    assigned_portals: [String!]
    config: [EnvConfigPairInput!]!
  }

  """
  What an import did. Entries are reported by name so an operator can see
  which credentials were overwritten, and skipped names say what the file
  asked for that this server does not have (an unknown category, or no name).
  """
  type EnvImportResult {
    created: [String!]!
    updated: [String!]!
    skipped: [String!]!
  }

  "Server-side table page for the shared table engine (envEntriesTable)."
  type EnvEntryTablePage {
    rows: [EnvEntry!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type EnvTestResult {
    ok: Boolean!
    message: String!
  }

  """
  How many times one entry has been tested in the current window, against the
  cap its category is set to. Every test spends one, and a test over the cap is
  answered without reaching the vendor — repeated wrong sign-ins are what get
  an account locked.
  """
  type EnvTestAttempts {
    "Tests run in the current window, the one that returned this included."
    used: Int!
    "The most tests one window allows. 0 means unlimited."
    max: Int!
    "Tests left in the window. Null when unlimited."
    left: Int
    "How long a window lasts, in hours."
    window_hours: Int!
    "When the count starts again. Null when no test has run in this window."
    resets_at: String
  }

  "One category's cap, with its label for the settings form."
  type EnvAttemptLimit {
    category: EnvCategory!
    label: String!
    "0 means unlimited."
    max_attempts: Int!
  }

  "The test-attempt caps for every category (Environment Variables → Settings)."
  type EnvAttemptSettings {
    window_hours: Int!
    limits: [EnvAttemptLimit!]!
    updated_at: String
  }

  input EnvAttemptLimitInput {
    category: EnvCategory!
    "0 means unlimited."
    max_attempts: Int!
  }

  input EnvAttemptSettingsInput {
    "How long a count lasts before it starts again, in hours (1 to 720)."
    window_hours: Int!
    "The categories to change. One left out keeps its cap."
    limits: [EnvAttemptLimitInput!]!
  }

  "Richer result for the interactive per-category tests (returns a URL or data payload)."
  type EnvTestRichResult {
    ok: Boolean!
    message: String!
    url: String
    data: String
    "Where the entry's attempt count stands after this test. Null for a step that spends none."
    attempts: EnvTestAttempts
  }

  """
  The outcome of proving one entry's credentials against its vendor.

  The details list carries everything that is not the headline — granted
  scopes, live-vs-test mode, how long a token lasts. Neither field ever
  contains a credential; both are shown in the portal and kept in the
  entry's test history.
  """
  type EnvConnectionTestResult {
    ok: Boolean!
    message: String!
    details: [String!]!
    "Where the entry's attempt count stands after this test."
    attempts: EnvTestAttempts
  }

  "One call of MSG91's OTP widget, run from the Tech portal against a saved entry."
  enum EnvMsg91TestAction {
    "Send a REAL SMS code to the number — answers with the request id."
    SEND_OTP
    "Re-send the code of a live request, optionally over another channel."
    RETRY_OTP
    "Check a code against a request id — answers with MSG91's access token."
    VERIFY_OTP
    "Ask MSG91 whether an access token from VERIFY_OTP is one it issued."
    VERIFY_ACCESS_TOKEN
  }

  input EnvMsg91TestInput {
    action: EnvMsg91TestAction!
    "Country code, e.g. +91 — SEND_OTP only."
    phone_extension: String
    "The number without its country code — SEND_OTP only."
    phone_number: String
    "The request id SEND_OTP answered with — RETRY_OTP and VERIFY_OTP."
    req_id: String
    "The code that arrived — VERIFY_OTP only."
    otp: String
    "MSG91 channel code for RETRY_OTP: 11 SMS, 4 voice, 3 email, 12 WhatsApp. Blank uses the widget's own."
    retry_channel: Int
    "The token VERIFY_OTP answered with — VERIFY_ACCESS_TOKEN only."
    access_token: String
  }

  input EnvConnectionTestInput {
    """
    Where a provider whose only real credential check is a live send should
    send it (today: AiSensy). Country code + number, digits only. Left blank,
    the signed-in admin's own profile phone is used.
    """
    to: String
  }

  "Whether THIS session has typed the root admin's emailed code recently."
  type EnvAccessStatus {
    unlocked: Boolean!
    "When the unlock ends. Null while locked."
    expires_at: String
    "The masked mailbox the code goes to."
    sent_to: String!
  }

  type EnvAccessCodeRequest {
    challenge_id: ID!
    expires_at: String!
    resend_after_seconds: Int!
    sent_to: String!
  }

  "One press of an entry's Test button. Never carries a credential."
  type EnvTestLogEntry {
    id: ID!
    entry_id: ID!
    entry_name: String!
    category: EnvCategory!
    "Which test ran: QUICK, CONNECTION, EMAIL, IMAGEKIT_UPLOAD, PEXELS, TWILIO_CALL, VOBIZ_CALL, OPENAI, GEMINI, MSG91_SEND."
    kind: String!
    ok: Boolean!
    message: String!
    "Who ran it, when known."
    tested_by: String
    created_at: String!
  }

  type EnvCategoryCounts {
    category: EnvCategory!
    total: Int!
    active: Int!
    tested: Int!
    passing: Int!
    failing: Int!
    untested: Int!
  }

  "Counts for the Environment Variables mini dashboard. No value is ever read."
  type EnvOverview {
    total: Int!
    active: Int!
    tested: Int!
    passing: Int!
    failing: Int!
    untested: Int!
    "Every category this server knows."
    services: Int!
    "Categories with an active default entry serving."
    services_ready: Int!
    categories: [EnvCategoryCounts!]!
  }

  extend type Query {
    "Whether this session has unlocked Environment Variables."
    envAccessStatus: EnvAccessStatus!
    "Test history, newest first: one entry, one category, or everything."
    envTestHistory(entryId: ID, category: EnvCategory, limit: Int): [EnvTestLogEntry!]!
    envOverview: EnvOverview!
    envEntries(filter: EnvEntryFilter): [EnvEntry!]!
    envEntriesTable(query: TableQueryInput): EnvEntryTablePage!
    envEntry(id: ID!): EnvEntry
    envCategories: [EnvCategoryDef!]!
    "Entries currently assigned to a portal (by portal key)."
    envEntriesForPortal(portalKey: String!): [EnvEntry!]!
    "Where one entry's test-attempt count stands. Spends nothing."
    envTestAttempts(id: ID!): EnvTestAttempts!
    "The test-attempt caps for every category."
    envAttemptSettings: EnvAttemptSettings!
  }

  extend type Mutation {
    "Email a code to the root admin; typing it unlocks Environment Variables for this session."
    requestEnvAccessCode: EnvAccessCodeRequest!
    verifyEnvAccessCode(challengeId: ID!, code: String!): EnvAccessStatus!
    "End this session's unlock now."
    lockEnvAccess: EnvAccessStatus!
    createEnvEntry(input: CreateEnvEntryInput!): EnvEntry!
    updateEnvEntry(id: ID!, input: UpdateEnvEntryInput!): EnvEntry!
    deleteEnvEntry(id: ID!): Boolean!
    setDefaultEnvEntry(id: ID!): EnvEntry!
    testEnvEntry(id: ID!): EnvTestResult!
    "Set how many times an entry of each category may be tested per window."
    updateEnvAttemptSettings(input: EnvAttemptSettingsInput!): EnvAttemptSettings!
    "Replace the full set of entries assigned to a portal."
    setPortalEnvEntries(portalKey: String!, entryIds: [ID!]!): [EnvEntry!]!

    """
    Restore entries from an exported JSON file, matching on category + name:
    a name this server already has is updated in place, a new one is created.

    Blank secrets are left alone rather than written, which is what makes an
    export that was hand-edited safe to re-import — deleting a value from the
    file does not wipe the credential the server is running on.
    """
    importEnvEntries(entries: [ImportEnvEntryInput!]!): EnvImportResult!

    """
    Prove one entry's saved credentials against its vendor.

    Takes the ENTRY id rather than a category on purpose: a category can hold
    several entries and only one of them is the default, so a category-keyed
    test would report a credential the operator is not looking at. The category
    comes from the entry, which is what keeps this ONE mutation instead of a
    near-identical one per provider.

    Some of these perform a REAL action — AiSensy's key can make no call except
    sending, so testing it sends a WhatsApp message.
    """
    testEnvConnection(id: ID!, input: EnvConnectionTestInput): EnvConnectionTestResult!

    "Interactive tests — these perform REAL actions (send email, place calls, upload, AI calls)."
    testEnvEmail(id: ID!, to: String!): EnvTestRichResult!
    testEnvImagekitUpload(id: ID!, fileBase64: String!, fileName: String!): EnvTestRichResult!
    testEnvPexels(id: ID!, query: String!): EnvTestRichResult!
    testEnvTwilioCall(id: ID!, to: String!): EnvTestRichResult!
    "Place a real Vobiz test call from this entry's caller ID to the number given."
    testEnvVobizCall(id: ID!, to: String!): EnvTestRichResult!
    testEnvOpenai(id: ID!, prompt: String!): EnvTestRichResult!
    testEnvGemini(id: ID!, prompt: String!): EnvTestRichResult!
    """
    One step of the MSG91 OTP widget with this entry's keys. SEND_OTP and
    RETRY_OTP deliver a real, billed message. The data field carries what the
    next step needs: the request id, or the access token.
    """
    testEnvMsg91(id: ID!, input: EnvMsg91TestInput!): EnvTestRichResult!
  }
`;

/** The EnvCategory values the SDL above spells out, read from the parsed document. */
const SDL_CATEGORIES = envEntryTypeDefs.definitions.flatMap((definition) =>
  definition.kind === Kind.ENUM_TYPE_DEFINITION && definition.name.value === 'EnvCategory'
    ? (definition.values ?? []).map((value) => value.name.value)
    : []
);

if (SDL_CATEGORIES.join(',') !== ENV_CATEGORIES.join(',')) {
  throw new Error(
    `EnvCategory drift: the SDL enum lists [${SDL_CATEGORIES.join(', ')}] but ENV_CATEGORIES ` +
      `is [${ENV_CATEGORIES.join(', ')}]. Update envEntry.schema.ts to match.`
  );
}
