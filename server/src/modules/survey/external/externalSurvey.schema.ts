import gql from 'graphql-tag';

/**
 * External surveys (built in the Onboarding portal, answered on duncit.com),
 * the Survey Dashboard and the survey logs (internal + external).
 *
 * The `public*` / `*ExternalSurvey*` visitor operations take no sign-in: a
 * response is held by the secret token `startExternalSurvey` returns, and the
 * captcha sits on submit.
 */
export const externalSurveyTypeDefs = gql`
  enum ExternalSurveyAudience {
    VENUE
    HOST
    ECOMM
    CLUB_ADMIN
    FREELANCER
    CREATOR
    COMMUNITY
    MEMBER
    GENERAL
  }
  "AUTH asks for an email at the end and proves it with a code; UNAUTH is anonymous."
  enum ExternalSurveyMode {
    AUTH
    UNAUTH
  }
  enum ExternalSurveyStatus {
    DRAFT
    PUBLISHED
    CLOSED
  }
  enum ExternalQuestionType {
    SECTION
    SHORT_TEXT
    LONG_TEXT
    SINGLE_CHOICE
    MULTI_CHOICE
    DROPDOWN
    IMAGE_CHOICE
    YES_NO
    RATING
    NPS
    NUMBER
    EMAIL
    PHONE
    DATE
  }
  enum ExternalSurveyResponseStatus {
    IN_PROGRESS
    COMPLETED
  }
  enum SurveyLogChannel {
    INTERNAL
    EXTERNAL
  }

  type ExternalSurveyOption {
    oid: ID!
    label: String!
    image_url: String
  }
  type ExternalSurveyQuestion {
    qid: ID!
    type: ExternalQuestionType!
    title: String!
    description: String
    required: Boolean!
    image_url: String
    placeholder: String
    options: [ExternalSurveyOption!]!
    min_value: Float
    max_value: Float
    "RATING only: how many stars (3 to 10)."
    scale_max: Int
  }

  type ExternalSurvey {
    id: ID!
    code: String!
    "The public link on duncit.com."
    url: String!
    path: String!
    title: String!
    description: String!
    audience: ExternalSurveyAudience!
    mode: ExternalSurveyMode!
    status: ExternalSurveyStatus!
    cover_image_url: String
    questions: [ExternalSurveyQuestion!]!
    question_count: Int!
    thank_you_title: String!
    thank_you_message: String!
    cta_label: String
    cta_url: String
    show_progress: Boolean!
    close_at: String
    response_limit: Int
    views: Int!
    published_at: String
    created_by: String
    updated_by: String
    created_at: String!
    updated_at: String!
  }

  type ExternalSurveyTablePage {
    rows: [ExternalSurvey!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input ExternalSurveyOptionInput {
    oid: ID
    label: String!
    image_url: String
  }
  input ExternalSurveyQuestionInput {
    qid: ID
    type: ExternalQuestionType!
    title: String!
    description: String
    required: Boolean
    image_url: String
    placeholder: String
    options: [ExternalSurveyOptionInput!]
    min_value: Float
    max_value: Float
    scale_max: Int
  }
  input ExternalSurveyInput {
    title: String!
    description: String
    audience: ExternalSurveyAudience!
    mode: ExternalSurveyMode!
    cover_image_url: String
    questions: [ExternalSurveyQuestionInput!]!
    thank_you_title: String
    thank_you_message: String
    cta_label: String
    cta_url: String
    show_progress: Boolean
    close_at: String
    response_limit: Int
  }

  type ExternalSurveyAnswerItem {
    qid: ID!
    title: String!
    type: ExternalQuestionType!
    "The answer in words ('' when skipped)."
    answer: String!
  }
  type ExternalSurveyMatchedLead {
    entity_type: CrmEntityType!
    lead_id: ID!
    name: String!
  }
  type ExternalSurveyTracking {
    utm_source: String
    utm_medium: String
    utm_campaign: String
    utm_content: String
    referrer: String
    device: String
    locale: String
  }
  type ExternalSurveyResponse {
    id: ID!
    survey_id: ID!
    survey_title: String!
    survey_code: String!
    audience: ExternalSurveyAudience!
    mode: ExternalSurveyMode!
    status: ExternalSurveyResponseStatus!
    progress: Int!
    answered_count: Int!
    question_count: Int!
    name: String
    email: String
    email_verified: Boolean!
    verified_at: String
    started_at: String
    completed_at: String
    duration_seconds: Int
    matched_user_id: ID
    matched_leads: [ExternalSurveyMatchedLead!]!
    tracking: ExternalSurveyTracking!
    items: [ExternalSurveyAnswerItem!]!
    created_at: String!
  }
  type ExternalSurveyResponseTablePage {
    rows: [ExternalSurveyResponse!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type SurveyOptionCount {
    id: String!
    label: String!
    count: Int!
  }
  type SurveyNps {
    "Promoters % minus detractors %, -100 to 100; null without answers."
    score: Int
    promoters: Int!
    passives: Int!
    detractors: Int!
  }
  type SurveyQuestionInsight {
    qid: ID!
    title: String!
    type: ExternalQuestionType!
    answered: Int!
    "Responses still in progress whose last answer was this question."
    stopped_after: Int!
    options: [SurveyOptionCount!]!
    average: Float
    nps: SurveyNps
    "The latest few written answers."
    samples: [String!]!
  }
  type SurveyDailyCount {
    date: String!
    count: Int!
  }
  "Rates are 0 to 1; null means not enough data, never 0."
  type ExternalSurveyInsights {
    survey_id: ID!
    views: Int!
    starts: Int!
    completions: Int!
    verified: Int!
    in_progress: Int!
    start_rate: Float
    completion_rate: Float
    verify_rate: Float
    avg_duration_seconds: Int
    stopped_before_first: Int!
    daily: [SurveyDailyCount!]!
    questions: [SurveyQuestionInsight!]!
  }

  type SurveyKeyCount {
    key: String!
    count: Int!
  }
  type SurveyDashboardExternal {
    surveys: Int!
    published: Int!
    drafts: Int!
    closed: Int!
    views: Int!
    starts: Int!
    completions: Int!
    verified: Int!
    completion_rate: Float
    avg_duration_seconds: Int
  }
  type SurveyDashboardInternal {
    responses: Int!
    app_responses: Int!
    lead_responses: Int!
    by_kind: [SurveyKeyCount!]!
    lead_by_source: [SurveyKeyCount!]!
  }
  type SurveyDashboardDay {
    date: String!
    external: Int!
    internal: Int!
  }
  type SurveyDashboardTopSurvey {
    id: ID!
    title: String!
    audience: String!
    mode: String!
    status: String!
    views: Int!
    completions: Int!
  }
  type SurveyDashboard {
    days: Int!
    external: SurveyDashboardExternal!
    internal: SurveyDashboardInternal!
    daily: [SurveyDashboardDay!]!
    by_audience: [SurveyKeyCount!]!
    by_device: [SurveyKeyCount!]!
    by_source: [SurveyKeyCount!]!
    top_surveys: [SurveyDashboardTopSurvey!]!
  }

  type SurveyLog {
    id: ID!
    channel: SurveyLogChannel!
    event: String!
    source: String!
    survey_id: ID
    survey_title: String!
    audience: String
    response_id: ID
    respondent_name: String
    respondent_email: String
    user_id: ID
    lead_entity: String
    lead_id: ID
    actor_id: ID
    detail: String
    created_at: String!
  }
  type SurveyLogTablePage {
    rows: [SurveyLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "What the duncit.com survey page draws."
  type PublicExternalSurvey {
    code: String!
    path: String!
    title: String!
    description: String!
    audience: ExternalSurveyAudience!
    mode: ExternalSurveyMode!
    cover_image_url: String
    show_progress: Boolean!
    thank_you_title: String!
    thank_you_message: String!
    cta_label: String
    cta_url: String
    accepting: Boolean!
    "CLOSED, EXPIRED (past its closing date) or FULL (response limit reached); null while open."
    closed_reason: String
    questions: [ExternalSurveyQuestion!]!
  }
  input ExternalSurveyTrackingInput {
    utm_source: String
    utm_medium: String
    utm_campaign: String
    utm_content: String
    referrer: String
    device: String
    locale: String
  }
  input StartExternalSurveyInput {
    code: String!
    tracking: ExternalSurveyTrackingInput
  }
  type ExternalSurveySession {
    response_id: ID!
    "Secret: every later call for this response must carry it."
    token: String!
  }
  input ExternalSurveyAnswerInput {
    qid: ID!
    value: String
    values: [String!]
  }
  input SaveExternalSurveyInput {
    response_id: ID!
    token: String!
    answers: [ExternalSurveyAnswerInput!]!
  }
  type ExternalSurveyProgress {
    progress: Int!
    answered_count: Int!
  }
  input SubmitExternalSurveyInput {
    response_id: ID!
    token: String!
    answers: [ExternalSurveyAnswerInput!]!
    name: String
    "AUTH surveys: required."
    email: String
    captcha_token: String
    captcha_answer: String
  }
  type ExternalSurveyOtp {
    sent: Boolean!
    expires_at: String
    resend_after_seconds: Int!
    expires_in_minutes: Int!
    "Only while no mail provider is configured."
    test_code: String
    error: String
  }
  type ExternalSurveySubmitResult {
    status: ExternalSurveyResponseStatus!
    needs_verification: Boolean!
    email: String
    otp: ExternalSurveyOtp
  }
  input ExternalSurveyOwnerInput {
    response_id: ID!
    token: String!
  }
  input VerifyExternalSurveyInput {
    response_id: ID!
    token: String!
    code: String!
  }
  type ExternalSurveyVerifyResult {
    verified: Boolean!
    email: String
  }

  extend type Query {
    "Onboarding: server-side table of external surveys."
    externalSurveysTable(query: TableQueryInput): ExternalSurveyTablePage!
    externalSurvey(id: ID!): ExternalSurvey
    "One survey's responses (finished and in progress)."
    externalSurveyResponsesTable(survey_id: ID!, query: TableQueryInput): ExternalSurveyResponseTablePage!
    externalSurveyResponse(id: ID!): ExternalSurveyResponse
    "Funnel, timing, drop-off and per-question answers of one survey; daily counts over the last \`days\` (default 30)."
    externalSurveyInsights(id: ID!, days: Int): ExternalSurveyInsights!
    "Survey Dashboard: external and internal survey activity over the last \`days\` (default 30)."
    surveyDashboard(days: Int): SurveyDashboard!
    "Survey Logs: every event of one channel (INTERNAL onboarding surveys, EXTERNAL duncit.com surveys)."
    surveyLogsTable(channel: SurveyLogChannel!, query: TableQueryInput): SurveyLogTablePage!
    "CRM lead page: verified external survey answers given with any of the lead's contact emails."
    crmLeadExternalSurveys(entity_type: CrmEntityType!, lead_id: ID!): [ExternalSurveyResponse!]!
    "Admin user page: verified external survey answers given with the user's account email."
    userExternalSurveyResponses(user_id: ID!): [ExternalSurveyResponse!]!
    "Public (duncit.com): a published or closed survey by its code. Drafts are never served."
    publicExternalSurvey(code: String!): PublicExternalSurvey!
  }

  extend type Mutation {
    createExternalSurvey(input: ExternalSurveyInput!): ExternalSurvey!
    updateExternalSurvey(id: ID!, input: ExternalSurveyInput!): ExternalSurvey!
    "A copy as a new draft with its own link. Without a title the copy keeps the original's."
    duplicateExternalSurvey(id: ID!, title: String): ExternalSurvey!
    "Publish (needs at least one question), close (stops taking answers) or move back to draft."
    setExternalSurveyStatus(id: ID!, status: ExternalSurveyStatus!): ExternalSurvey!
    "Deletes a survey with no completed responses; one with completed responses must be closed instead."
    deleteExternalSurvey(id: ID!): Boolean!
    deleteExternalSurveyResponse(id: ID!): Boolean!
    "Public (duncit.com): count an open of the link."
    recordExternalSurveyView(code: String!): Boolean!
    "Public (duncit.com): begin a response; returns its secret token."
    startExternalSurvey(input: StartExternalSurveyInput!): ExternalSurveySession!
    "Public (duncit.com): autosave the answers so far."
    saveExternalSurveyProgress(input: SaveExternalSurveyInput!): ExternalSurveyProgress!
    "Public (duncit.com): finish a response. AUTH surveys mail a code to the email given."
    submitExternalSurvey(input: SubmitExternalSurveyInput!): ExternalSurveySubmitResult!
    "Public (duncit.com): mail a new code for an AUTH response."
    resendExternalSurveyCode(input: ExternalSurveyOwnerInput!): ExternalSurveyOtp!
    "Public (duncit.com): prove the email of an AUTH response; sends the thank-you and the answers."
    verifyExternalSurveyEmail(input: VerifyExternalSurveyInput!): ExternalSurveyVerifyResult!
  }
`;
