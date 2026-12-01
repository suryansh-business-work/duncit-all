import gql from 'graphql-tag';

/** Marketing › Competitors: who competes with each Duncit business, what they do, how both score, and what to do about it. */
export const competitorTypeDefs = gql`
  "The public places a competitor, or Duncit itself, is read from."
  enum CompetitorSourceKind {
    INSTAGRAM
    YOUTUBE
    WEBSITE
    FACEBOOK
    THREADS
    X
    LINKEDIN
    PINTEREST
    TELEGRAM
    "A WhatsApp group one of the linked numbers is already in."
    WHATSAPP_GROUP
    "A business's listing on Google Maps."
    GOOGLE_PLACE
    PLAY_STORE
    APP_STORE
    "One page read for what it says: an article, a price list, a review."
    REFERENCE
  }

  "Whose it is: a competitor's, or Duncit's own for one business."
  enum CompetitorOwner {
    COMPETITOR
    OWN
  }

  "PARTIAL: read with something missing. UNREADABLE: the place lets nobody read it. message says why."
  enum CompetitorSourceStatus {
    NEW
    OK
    PARTIAL
    UNREADABLE
    FAILED
  }

  "How the figures were read. WEB_SEARCH is only what Google shows of an account, never the network's own number."
  enum CompetitorReadWay {
    OFFICIAL_API
    CONNECTED_ACCOUNT
    PUBLIC_PAGE
    WEB_SEARCH
    WHATSAPP
  }

  enum CompetitorStatus {
    ACTIVE
    "Kept, not read by the schedule and not scored."
    PAUSED
    "Off every list until it is made active again."
    ARCHIVED
  }

  "Added by a person, or found by a search or on the competitor's own site."
  enum CompetitorOrigin {
    MANUAL
    FOUND
  }

  "What a score is made of, each 0-100. A dimension nothing public measures is null and left out, never 0."
  enum CompetitorDimension {
    "Followers and subscribers, against the biggest in the business."
    REACH
    "Likes and comments per follower."
    ENGAGEMENT
    "Posts a week and how recent the last one is."
    ACTIVITY
    "Followers gained in 30 days; 50 is no change."
    GROWTH
    "How many formats are used, and views per post."
    CONTENT
    "The website checks that pass."
    WEB
    "Public ratings on Google Maps, the app stores and the website."
    REPUTATION
    "WhatsApp and Telegram members and how much is written there."
    COMMUNITY
  }

  enum CompetitorItemKind {
    POST
    VIDEO
    PAGE
    "A group message, kept without its sender and with every contact removed."
    MESSAGE
    "A search result or a store release."
    RESULT
  }

  enum CompetitorSuggestionStatus {
    NEW
    PLANNED
    IN_PROGRESS
    DONE
    DISMISSED
  }

  enum CompetitorArea {
    CONTENT
    ADS
    OFFER
    PRODUCT
    COMMUNITY
    PARTNERSHIP
    WEBSITE
    SEO
    REPUTATION
    OTHER
  }

  enum CompetitorLevel {
    LOW
    MEDIUM
    HIGH
  }

  enum CompetitorCandidateStatus {
    NEW
    ADDED
    DISMISSED
  }

  enum CompetitorSearchStatus {
    RUNNING
    DONE
    FAILED
  }

  type CompetitorWeight {
    key: CompetitorDimension!
    "0-100; what this dimension counts for."
    weight: Int!
  }

  "One line of Duncit's own work, with its own accounts, competitors and weights."
  type CompetitorBusiness {
    id: ID!
    name: String!
    description: String!
    keywords: [String!]!
    cities: [String!]!
    "Null: the weights of Settings."
    weights: [CompetitorWeight!]
    is_active: Boolean!
    syncing: Boolean!
    comparing: Boolean!
    "Why the last comparison failed; empty when it did not."
    analysis_error: String!
    last_synced_at: String
    last_analysis_at: String
    next_analysis_at: String
  }

  "What the AI wrote about a competitor, from what its own accounts and pages published."
  type CompetitorContext {
    summary: String!
    positioning: String!
    audience: String!
    offers: [String!]!
    pricing: String!
    content_themes: [String!]!
    tone: String!
    strengths: [String!]!
    weaknesses: [String!]!
    recent_moves: [String!]!
    updated_at: String
  }

  type Competitor {
    id: ID!
    name: String!
    description: String!
    "The team's own notes; the AI reads them too."
    notes: String!
    city: String!
    logo_url: String!
    business_ids: [ID!]!
    status: CompetitorStatus!
    origin: CompetitorOrigin!
    context: CompetitorContext
    "Why the context could not be written last time; empty when it could."
    context_error: String!
    source_count: Int!
    failing_sources: Int!
    "Its latest overall score; null until something was measured."
    last_score: Float
    syncing: Boolean!
    last_synced_at: String
    created_at: String
  }

  type CompetitorPage {
    rows: [Competitor!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CompetitorSourceProfile {
    name: String!
    bio: String!
    picture_url: String!
    website: String!
  }

  "What a read measured. Null: not published, or not readable."
  type CompetitorSourceMetrics {
    followers: Float
    posts_total: Float
    posts_30d: Float
    posts_per_week: Float
    days_since_last_post: Float
    engagement_rate_pct: Float
    avg_likes: Float
    avg_comments: Float
    avg_views: Float
    video_share_pct: Float
    formats: Float
    rating: Float
    rating_count: Float
    members: Float
    messages_per_week: Float
    pages: Float
    web_score: Float
  }

  type CompetitorCheck {
    key: String!
    passed: Boolean!
  }

  type CompetitorSource {
    id: ID!
    owner: CompetitorOwner!
    owner_id: ID!
    kind: CompetitorSourceKind!
    url: String!
    handle: String!
    label: String!
    origin: CompetitorOrigin!
    is_active: Boolean!
    status: CompetitorSourceStatus!
    read_by: CompetitorReadWay
    "Why it is partial, unreadable or failed; empty when nothing is missing."
    message: String!
    profile: CompetitorSourceProfile!
    metrics: CompetitorSourceMetrics!
    "The website checks, by name."
    checks: [CompetitorCheck!]!
    last_synced_at: String
    next_sync_at: String
  }

  type CompetitorItem {
    id: ID!
    owner: CompetitorOwner!
    owner_id: ID!
    owner_name: String!
    source_kind: CompetitorSourceKind!
    kind: CompetitorItemKind!
    title: String!
    text: String!
    url: String!
    media_type: String!
    published_at: String
    likes: Float
    comments: Float
    views: Float
    hashtags: [String!]!
    first_seen_at: String
  }

  type CompetitorItemPage {
    rows: [CompetitorItem!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CompetitorDimensionScore {
    key: CompetitorDimension!
    score: Float
    weight: Float!
  }

  "Everything measured about one subject across its accounts."
  type CompetitorMetrics {
    followers: Float
    followers_change_pct: Float
    engagement_rate_pct: Float
    posts_per_week: Float
    days_since_last_post: Float
    formats: Float
    video_share_pct: Float
    avg_views: Float
    web_score: Float
    rating: Float
    rating_count: Float
    members: Float
    messages_per_week: Float
  }

  "One subject in a business's ranking: Duncit (OWN) or a competitor."
  type CompetitorRanked {
    owner: CompetitorOwner!
    owner_id: ID!
    name: String!
    "0-100, or null when nothing was measured."
    overall: Float
    rank: Int
    "How much of the weight rests on something measured, 0-100."
    coverage_pct: Float!
    dimensions: [CompetitorDimensionScore!]!
    metrics: CompetitorMetrics!
  }

  type CompetitorDimensionGap {
    key: CompetitorDimension!
    own: Float
    average: Float
    best: Float
    best_name: String!
  }

  type CompetitorScoreTrend {
    days: [String!]!
    own: [Float]!
    best: [Float]!
    average: [Float]!
  }

  type CompetitorAudienceTrend {
    days: [String!]!
    own: [Float]!
    competitors: [Float]!
  }

  type CompetitorAudienceShare {
    owner: CompetitorOwner!
    owner_id: ID!
    name: String!
    followers: Float!
    share_pct: Float!
  }

  type CompetitorKindCount {
    kind: CompetitorSourceKind!
    count: Int!
  }

  "Where Duncit stands in one business."
  type CompetitorBusinessRow {
    id: ID!
    name: String!
    competitors: Int!
    own_score: Float
    own_rank: Int
    "How many of the business have a score."
    ranked: Int!
    average_score: Float
    best_score: Float
    best_name: String!
    open_suggestions: Int!
  }

  type CompetitorTotals {
    competitors: Int!
    sources: Int!
    "Accounts that could not be read."
    failing_sources: Int!
    "Posts and pages first seen in the window."
    new_items: Int!
    "Found online and waiting on a person."
    candidates: Int!
    open_suggestions: Int!
  }

  type CompetitorEvidence {
    label: String!
    url: String!
  }

  type CompetitorPoint {
    area: CompetitorArea!
    title: String!
    competitors_do: String!
    we_do: String!
    gap: String!
    recommendation: String!
    impact: CompetitorLevel!
    competitor_ids: [ID!]!
    evidence: [CompetitorEvidence!]!
  }

  type CompetitorAnalysisScore {
    owner_id: ID!
    name: String!
    overall: Float
  }

  "One AI comparison of a business with its competitors, with the posts and pages it rests on."
  type CompetitorAnalysis {
    id: ID!
    business_id: ID!
    headline: String!
    summary: String!
    points: [CompetitorPoint!]!
    strengths: [String!]!
    weaknesses: [String!]!
    opportunities: [String!]!
    threats: [String!]!
    own_score: Float
    scores: [CompetitorAnalysisScore!]!
    suggestion_count: Int!
    run_id: String!
    created_at: String
  }

  type CompetitorDashboard {
    "The business shown: the one asked for, else the first active one; null when there is none."
    business: CompetitorBusiness
    "Every active business, with our score beside the competitors'."
    businesses: [CompetitorBusinessRow!]!
    totals: CompetitorTotals!
    ranking: [CompetitorRanked!]!
    dimensions: [CompetitorDimensionGap!]!
    score_trend: CompetitorScoreTrend!
    audience_trend: CompetitorAudienceTrend!
    audience: [CompetitorAudienceShare!]!
    source_kinds: [CompetitorKindCount!]!
    top_items: [CompetitorItem!]!
    latest_analysis: CompetitorAnalysis
  }

  type CompetitorComparison {
    business: CompetitorBusiness!
    weights: [CompetitorWeight!]!
    subjects: [CompetitorRanked!]!
    dimensions: [CompetitorDimensionGap!]!
    "The newest comparison; null before the first."
    analysis: CompetitorAnalysis
    history: [CompetitorAnalysis!]!
  }

  type CompetitorBusinessScore {
    business_id: ID!
    business_name: String!
    overall: Float
    rank: Int
    ranked: Int!
    coverage_pct: Float!
    own_score: Float
    dimensions: [CompetitorDimensionScore!]!
    metrics: CompetitorMetrics!
  }

  type CompetitorFollowerTrend {
    days: [String!]!
    followers: [Float]!
  }

  type CompetitorDetail {
    competitor: Competitor!
    sources: [CompetitorSource!]!
    "Its score in each business it competes with."
    scores: [CompetitorBusinessScore!]!
    audience_trend: CompetitorFollowerTrend!
  }

  type CompetitorSuggestion {
    id: ID!
    business_id: ID!
    business_name: String!
    title: String!
    detail: String!
    "What the competitors do that it answers."
    why: String!
    area: CompetitorArea!
    impact: CompetitorLevel!
    effort: CompetitorLevel!
    status: CompetitorSuggestionStatus!
    origin: CompetitorOrigin!
    competitor_ids: [ID!]!
    competitor_names: [String!]!
    evidence: [CompetitorEvidence!]!
    assignee_id: ID
    assignee_name: String!
    due_at: String
    note: String!
    "How many comparisons suggested it."
    times_suggested: Int!
    last_suggested_at: String
    done_at: String
    created_at: String
  }

  type CompetitorSuggestionPage {
    rows: [CompetitorSuggestion!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A possible competitor the internet search found, waiting on a person."
  type CompetitorCandidate {
    id: ID!
    business_id: ID!
    name: String!
    website: String!
    links: [String!]!
    city: String!
    why: String!
    "0-100: how directly it competes."
    fit_score: Float
    snippet: String!
    status: CompetitorCandidateStatus!
    competitor_id: ID
    created_at: String
  }

  type CompetitorCandidatePage {
    rows: [CompetitorCandidate!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type CompetitorSearch {
    id: ID!
    business_id: ID!
    brief: String!
    queries: [String!]!
    status: CompetitorSearchStatus!
    found: Int!
    added: Int!
    error: String!
    created_at: String
    finished_at: String
  }

  type CompetitorSettings {
    sync_enabled: Boolean!
    sync_every_hours: Int!
    posts_per_source: Int!
    pages_per_site: Int!
    read_whatsapp: Boolean!
    messages_per_group: Int!
    auto_attach_links: Boolean!
    retention_days: Int!
    analysis_enabled: Boolean!
    analysis_every_days: Int!
    suggestions_per_analysis: Int!
    discovery_enabled: Boolean!
    discovery_every_days: Int!
    candidates_per_search: Int!
    intel_index: Boolean!
    intel_own_knowledge: Boolean!
    weights: [CompetitorWeight!]!
    "Whether the Serper key is there; internet search needs it."
    search_ready: Boolean!
    "Whether an Instagram account is connected; Instagram is read through it."
    instagram_ready: Boolean!
    "Whether a YouTube channel is connected; subscribers and views are read through it."
    youtube_ready: Boolean!
    "Whether a WhatsApp number is linked in CRM."
    whatsapp_ready: Boolean!
    "Documents Intel holds from here."
    intel_documents: Int!
  }

  type CompetitorWhatsappGroup {
    jid: ID!
    name: String!
    members: Int!
  }

  type CompetitorOwnAccount {
    id: ID!
    platform: String!
    name: String!
    handle: String!
    followers: Int!
  }

  input CompetitorWeightInput {
    key: CompetitorDimension!
    weight: Int!
  }

  "A field left out stays as it is when a business is changed; null weights follow Settings again."
  input CompetitorBusinessInput {
    "Needed to add one."
    name: String
    "What the business does, for whom. The AI and the internet search read it."
    description: String
    keywords: [String!]
    cities: [String!]
    "Every dimension once, or null for the weights of Settings."
    weights: [CompetitorWeightInput!]
    is_active: Boolean
  }

  input CompetitorInput {
    name: String
    description: String
    notes: String
    city: String
    business_ids: [ID!]
    status: CompetitorStatus
    "Links to its site and accounts; each network is recognised from the address. Read on create only."
    links: [String!]
  }

  "Either competitor_id or business_id, and one of link, whatsapp_group_jid or social_account_id."
  input CompetitorSourceInput {
    competitor_id: ID
    business_id: ID
    "A full address, or an account's name with kind set."
    link: String
    "Left out: told from the address."
    kind: CompetitorSourceKind
    label: String
    whatsapp_group_jid: ID
    "One of Duncit's own connected accounts; only for a business."
    social_account_id: ID
  }

  input CompetitorSourceUpdateInput {
    label: String
    is_active: Boolean
  }

  input CompetitorSuggestionInput {
    business_id: ID!
    title: String!
    detail: String
    area: CompetitorArea
    impact: CompetitorLevel
    effort: CompetitorLevel
    competitor_ids: [ID!]
  }

  "A field left out stays as it is; null clears the person or the date."
  input CompetitorSuggestionChangeInput {
    status: CompetitorSuggestionStatus
    impact: CompetitorLevel
    effort: CompetitorLevel
    assignee_id: ID
    due_at: String
    note: String
  }

  "A field left out stays as it is."
  input CompetitorSettingsInput {
    sync_enabled: Boolean
    sync_every_hours: Int
    posts_per_source: Int
    pages_per_site: Int
    read_whatsapp: Boolean
    messages_per_group: Int
    auto_attach_links: Boolean
    retention_days: Int
    analysis_enabled: Boolean
    analysis_every_days: Int
    suggestions_per_analysis: Int
    discovery_enabled: Boolean
    discovery_every_days: Int
    candidates_per_search: Int
    intel_index: Boolean
    intel_own_knowledge: Boolean
    weights: [CompetitorWeightInput!]
  }

  extend type Query {
    "Marketing: Duncit beside its competitors in one business: scores, audience, trends, their best posts, and where Duncit stands in every business."
    competitorDashboard(business_id: ID, days: Int): CompetitorDashboard!
    "Marketing: the tracked competitors, with their latest score. Archived ones only when filtered for."
    competitorsTable(query: TableQueryInput, business_id: ID): CompetitorPage!
    "Marketing: one competitor, its accounts and links, its context, and its score in each business."
    competitorDetail(id: ID!, days: Int): CompetitorDetail!
    "Marketing: posts, videos, pages and group messages that were read, of one competitor or of everyone in a business."
    competitorItemsTable(query: TableQueryInput, competitor_id: ID, business_id: ID): CompetitorItemPage!
    "Marketing: one business's scores side by side, its weights, and the AI's comparisons."
    competitorComparison(business_id: ID!): CompetitorComparison!
    "Marketing: the AI's comparisons of one business, newest first."
    competitorAnalyses(business_id: ID!, limit: Int): [CompetitorAnalysis!]!
    "Marketing: action items from the comparisons, and those written by hand."
    competitorSuggestionsTable(query: TableQueryInput, business_id: ID, competitor_id: ID): CompetitorSuggestionPage!
    "Marketing: possible competitors the internet search found."
    competitorCandidatesTable(query: TableQueryInput, business_id: ID): CompetitorCandidatePage!
    "Marketing: the last ten internet searches for competitors."
    competitorSearches(business_id: ID): [CompetitorSearch!]!
    "Marketing: Duncit's businesses that have competitors."
    competitorBusinesses: [CompetitorBusiness!]!
    "Marketing: Duncit's own accounts and links in one business, which its score is made from."
    competitorOwnSources(business_id: ID!): [CompetitorSource!]!
    "Marketing: how competitors are read, compared and searched for."
    competitorSettings: CompetitorSettings!
    "Marketing: WhatsApp groups the linked numbers are in, to track one as a source."
    competitorWhatsappGroups(search: String): [CompetitorWhatsappGroup!]!
    "Marketing: Duncit's connected accounts, to add to a business's own side."
    competitorOwnAccounts: [CompetitorOwnAccount!]!
  }

  extend type Mutation {
    "Marketing managers: add a business, or change one by id."
    saveCompetitorBusiness(id: ID, input: CompetitorBusinessInput!): CompetitorBusiness!
    "Marketing managers: delete a business with its scores, comparisons and suggestions. Refused while a competitor is only in it."
    deleteCompetitorBusiness(id: ID!): Boolean!
    "Marketing: track a competitor, with the links to its site and accounts."
    createCompetitor(input: CompetitorInput!): Competitor!
    "Marketing: change a competitor. A field left out stays as it is."
    updateCompetitor(id: ID!, input: CompetitorInput!): Competitor!
    "Marketing managers: delete a competitor with everything read about it."
    deleteCompetitor(id: ID!): Boolean!
    "Marketing: track one more account, link or WhatsApp group."
    addCompetitorSource(input: CompetitorSourceInput!): CompetitorSource!
    "Marketing: name an account or link, or switch reading it on or off."
    updateCompetitorSource(id: ID!, input: CompetitorSourceUpdateInput!): CompetitorSource!
    "Marketing: take an account or link off, with what was read from it."
    removeCompetitorSource(id: ID!): Boolean!
    "Marketing: read one competitor's accounts now. It goes on after the answer."
    syncCompetitor(id: ID!): Competitor!
    "Marketing: read everyone in a business now: our own accounts, then each competitor."
    syncCompetitorBusiness(business_id: ID!): CompetitorBusiness!
    "Marketing managers: compare a business with its competitors now, and suggest what to do. It goes on after the answer and uses AI."
    runCompetitorAnalysis(business_id: ID!): CompetitorBusiness!
    "Marketing managers: search the internet for competitors of a business. Uses search credits and AI."
    startCompetitorSearch(business_id: ID!, brief: String): CompetitorSearch!
    "Marketing: track a competitor the search found, with the accounts it found."
    addCompetitorCandidate(id: ID!): Competitor!
    "Marketing: dismiss search results; they are not offered again. Answers how many."
    dismissCompetitorCandidates(ids: [ID!]!): Int!
    "Marketing: write a suggestion by hand."
    createCompetitorSuggestion(input: CompetitorSuggestionInput!): CompetitorSuggestion!
    "Marketing: plan, assign, finish or dismiss suggestions, up to 100 at once."
    updateCompetitorSuggestions(ids: [ID!]!, input: CompetitorSuggestionChangeInput!): [CompetitorSuggestion!]!
    "Marketing managers: delete a suggestion."
    deleteCompetitorSuggestion(id: ID!): Boolean!
    "Marketing managers: how often competitors are read, compared and searched for, the weights, and Intel."
    updateCompetitorSettings(input: CompetitorSettingsInput!): CompetitorSettings!
  }
`;
