import { gql } from '@apollo/client';

/** Marketing › Competitors: every page asks only for what it draws. */

const BUSINESS_FIELDS = gql`
  fragment CompetitorBusinessFields on CompetitorBusiness {
    id
    name
    description
    keywords
    cities
    weights {
      key
      weight
    }
    is_active
    syncing
    comparing
    analysis_error
    last_synced_at
    last_analysis_at
    next_analysis_at
  }
`;

const ROW_FIELDS = gql`
  fragment CompetitorRowFields on Competitor {
    id
    name
    city
    logo_url
    business_ids
    status
    origin
    source_count
    failing_sources
    last_score
    syncing
    last_synced_at
    created_at
  }
`;

const SOURCE_FIELDS = gql`
  fragment CompetitorSourceFields on CompetitorSource {
    id
    owner
    owner_id
    kind
    url
    handle
    label
    origin
    is_active
    status
    read_by
    message
    profile {
      name
      bio
    }
    metrics {
      followers
      posts_total
      posts_per_week
      days_since_last_post
      engagement_rate_pct
      avg_likes
      avg_comments
      avg_views
      video_share_pct
      rating
      rating_count
      members
      messages_per_week
      pages
      web_score
    }
    checks {
      key
      passed
    }
    last_synced_at
    next_sync_at
  }
`;

const ITEM_FIELDS = gql`
  fragment CompetitorItemFields on CompetitorItem {
    id
    owner
    owner_name
    source_kind
    kind
    title
    text
    url
    published_at
    likes
    comments
    views
  }
`;

const RANKED_FIELDS = gql`
  fragment CompetitorRankedFields on CompetitorRanked {
    owner
    owner_id
    name
    overall
    rank
    coverage_pct
    dimensions {
      key
      score
      weight
    }
    metrics {
      followers
      followers_change_pct
      engagement_rate_pct
      posts_per_week
    }
  }
`;

const GAP_FIELDS = gql`
  fragment CompetitorGapFields on CompetitorDimensionGap {
    key
    own
    average
    best
    best_name
  }
`;

const ANALYSIS_FIELDS = gql`
  fragment CompetitorAnalysisFields on CompetitorAnalysis {
    id
    headline
    summary
    points {
      area
      title
      competitors_do
      we_do
      gap
      recommendation
      impact
      competitor_ids
      evidence {
        label
        url
      }
    }
    strengths
    weaknesses
    opportunities
    threats
    own_score
    suggestion_count
    created_at
  }
`;

const SUGGESTION_FIELDS = gql`
  fragment CompetitorSuggestionFields on CompetitorSuggestion {
    id
    business_id
    business_name
    title
    detail
    why
    area
    impact
    effort
    status
    origin
    competitor_names
    evidence {
      label
      url
    }
    assignee_id
    assignee_name
    due_at
    note
    times_suggested
    created_at
  }
`;

const SEARCH_FIELDS = gql`
  fragment CompetitorSearchFields on CompetitorSearch {
    id
    brief
    status
    found
    added
    error
    created_at
  }
`;

const SETTINGS_FIELDS = gql`
  fragment CompetitorSettingsFields on CompetitorSettings {
    sync_enabled
    sync_every_hours
    posts_per_source
    pages_per_site
    read_whatsapp
    messages_per_group
    auto_attach_links
    retention_days
    analysis_enabled
    analysis_every_days
    suggestions_per_analysis
    discovery_enabled
    discovery_every_days
    candidates_per_search
    intel_index
    intel_own_knowledge
    weights {
      key
      weight
    }
    search_ready
    instagram_ready
    youtube_ready
    whatsapp_ready
    intel_documents
  }
`;

export const COMPETITOR_BUSINESSES = gql`
  query CompetitorBusinesses {
    competitorBusinesses {
      ...CompetitorBusinessFields
    }
  }
  ${BUSINESS_FIELDS}
`;

export const COMPETITOR_DASHBOARD = gql`
  query CompetitorDashboard($business_id: ID, $days: Int) {
    competitorDashboard(business_id: $business_id, days: $days) {
      business {
        id
        name
        syncing
        last_synced_at
      }
      businesses {
        id
        name
        competitors
        own_score
        own_rank
        ranked
        average_score
        best_score
        best_name
        open_suggestions
      }
      totals {
        competitors
        sources
        failing_sources
        new_items
        candidates
        open_suggestions
      }
      ranking {
        ...CompetitorRankedFields
      }
      dimensions {
        ...CompetitorGapFields
      }
      score_trend {
        days
        own
        best
        average
      }
      audience_trend {
        days
        own
        competitors
      }
      audience {
        owner
        owner_id
        name
        followers
        share_pct
      }
      source_kinds {
        kind
        count
      }
      top_items {
        ...CompetitorItemFields
      }
      latest_analysis {
        id
        headline
        summary
        created_at
      }
    }
  }
  ${RANKED_FIELDS}
  ${GAP_FIELDS}
  ${ITEM_FIELDS}
`;

export const COMPETITORS_TABLE = gql`
  query CompetitorsTable($query: TableQueryInput, $business_id: ID) {
    competitorsTable(query: $query, business_id: $business_id) {
      total
      rows {
        ...CompetitorRowFields
      }
    }
  }
  ${ROW_FIELDS}
`;

export const COMPETITOR_DETAIL = gql`
  query CompetitorDetail($id: ID!, $days: Int) {
    competitorDetail(id: $id, days: $days) {
      competitor {
        ...CompetitorRowFields
        description
        notes
        context_error
        context {
          summary
          positioning
          audience
          offers
          pricing
          content_themes
          tone
          strengths
          weaknesses
          recent_moves
          updated_at
        }
      }
      sources {
        ...CompetitorSourceFields
      }
      scores {
        business_id
        business_name
        overall
        rank
        ranked
        coverage_pct
        own_score
        dimensions {
          key
          score
          weight
        }
      }
      audience_trend {
        days
        followers
      }
    }
  }
  ${ROW_FIELDS}
  ${SOURCE_FIELDS}
`;

export const COMPETITOR_ITEMS_TABLE = gql`
  query CompetitorItemsTable($query: TableQueryInput, $competitor_id: ID, $business_id: ID) {
    competitorItemsTable(query: $query, competitor_id: $competitor_id, business_id: $business_id) {
      total
      rows {
        ...CompetitorItemFields
      }
    }
  }
  ${ITEM_FIELDS}
`;

export const COMPETITOR_COMPARISON = gql`
  query CompetitorComparison($business_id: ID!) {
    competitorComparison(business_id: $business_id) {
      business {
        ...CompetitorBusinessFields
      }
      weights {
        key
        weight
      }
      subjects {
        ...CompetitorRankedFields
      }
      dimensions {
        ...CompetitorGapFields
      }
      history {
        ...CompetitorAnalysisFields
      }
    }
  }
  ${BUSINESS_FIELDS}
  ${RANKED_FIELDS}
  ${GAP_FIELDS}
  ${ANALYSIS_FIELDS}
`;

export const COMPETITOR_SUGGESTIONS_TABLE = gql`
  query CompetitorSuggestionsTable($query: TableQueryInput, $business_id: ID, $competitor_id: ID) {
    competitorSuggestionsTable(query: $query, business_id: $business_id, competitor_id: $competitor_id) {
      total
      rows {
        ...CompetitorSuggestionFields
      }
    }
  }
  ${SUGGESTION_FIELDS}
`;

export const COMPETITOR_CANDIDATES_TABLE = gql`
  query CompetitorCandidatesTable($query: TableQueryInput, $business_id: ID) {
    competitorCandidatesTable(query: $query, business_id: $business_id) {
      total
      rows {
        id
        name
        website
        links
        city
        why
        fit_score
        status
        created_at
      }
    }
  }
`;

export const COMPETITOR_SEARCHES = gql`
  query CompetitorSearches($business_id: ID) {
    competitorSearches(business_id: $business_id) {
      ...CompetitorSearchFields
    }
  }
  ${SEARCH_FIELDS}
`;

export const COMPETITOR_OWN_SOURCES = gql`
  query CompetitorOwnSources($business_id: ID!) {
    competitorOwnSources(business_id: $business_id) {
      ...CompetitorSourceFields
    }
  }
  ${SOURCE_FIELDS}
`;

export const COMPETITOR_SETTINGS = gql`
  query CompetitorSettings {
    competitorSettings {
      ...CompetitorSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const COMPETITOR_WHATSAPP_GROUPS = gql`
  query CompetitorWhatsappGroups($search: String) {
    competitorWhatsappGroups(search: $search) {
      jid
      name
      members
    }
  }
`;

export const COMPETITOR_OWN_ACCOUNTS = gql`
  query CompetitorOwnAccounts {
    competitorOwnAccounts {
      id
      platform
      name
      handle
      followers
    }
  }
`;

export const SAVE_COMPETITOR_BUSINESS = gql`
  mutation SaveCompetitorBusiness($id: ID, $input: CompetitorBusinessInput!) {
    saveCompetitorBusiness(id: $id, input: $input) {
      ...CompetitorBusinessFields
    }
  }
  ${BUSINESS_FIELDS}
`;

export const DELETE_COMPETITOR_BUSINESS = gql`
  mutation DeleteCompetitorBusiness($id: ID!) {
    deleteCompetitorBusiness(id: $id)
  }
`;

export const CREATE_COMPETITOR = gql`
  mutation CreateCompetitor($input: CompetitorInput!) {
    createCompetitor(input: $input) {
      ...CompetitorRowFields
    }
  }
  ${ROW_FIELDS}
`;

export const UPDATE_COMPETITOR = gql`
  mutation UpdateCompetitor($id: ID!, $input: CompetitorInput!) {
    updateCompetitor(id: $id, input: $input) {
      ...CompetitorRowFields
      description
      notes
    }
  }
  ${ROW_FIELDS}
`;

export const DELETE_COMPETITOR = gql`
  mutation DeleteCompetitor($id: ID!) {
    deleteCompetitor(id: $id)
  }
`;

export const ADD_COMPETITOR_SOURCE = gql`
  mutation AddCompetitorSource($input: CompetitorSourceInput!) {
    addCompetitorSource(input: $input) {
      ...CompetitorSourceFields
    }
  }
  ${SOURCE_FIELDS}
`;

export const UPDATE_COMPETITOR_SOURCE = gql`
  mutation UpdateCompetitorSource($id: ID!, $input: CompetitorSourceUpdateInput!) {
    updateCompetitorSource(id: $id, input: $input) {
      ...CompetitorSourceFields
    }
  }
  ${SOURCE_FIELDS}
`;

export const REMOVE_COMPETITOR_SOURCE = gql`
  mutation RemoveCompetitorSource($id: ID!) {
    removeCompetitorSource(id: $id)
  }
`;

export const SYNC_COMPETITOR = gql`
  mutation SyncCompetitor($id: ID!) {
    syncCompetitor(id: $id) {
      id
      syncing
    }
  }
`;

export const SYNC_COMPETITOR_BUSINESS = gql`
  mutation SyncCompetitorBusiness($business_id: ID!) {
    syncCompetitorBusiness(business_id: $business_id) {
      id
      syncing
    }
  }
`;

export const RUN_COMPETITOR_ANALYSIS = gql`
  mutation RunCompetitorAnalysis($business_id: ID!) {
    runCompetitorAnalysis(business_id: $business_id) {
      id
      comparing
    }
  }
`;

export const START_COMPETITOR_SEARCH = gql`
  mutation StartCompetitorSearch($business_id: ID!, $brief: String) {
    startCompetitorSearch(business_id: $business_id, brief: $brief) {
      ...CompetitorSearchFields
    }
  }
  ${SEARCH_FIELDS}
`;

export const ADD_COMPETITOR_CANDIDATE = gql`
  mutation AddCompetitorCandidate($id: ID!) {
    addCompetitorCandidate(id: $id) {
      id
      name
    }
  }
`;

export const DISMISS_COMPETITOR_CANDIDATES = gql`
  mutation DismissCompetitorCandidates($ids: [ID!]!) {
    dismissCompetitorCandidates(ids: $ids)
  }
`;

export const CREATE_COMPETITOR_SUGGESTION = gql`
  mutation CreateCompetitorSuggestion($input: CompetitorSuggestionInput!) {
    createCompetitorSuggestion(input: $input) {
      ...CompetitorSuggestionFields
    }
  }
  ${SUGGESTION_FIELDS}
`;

export const UPDATE_COMPETITOR_SUGGESTIONS = gql`
  mutation UpdateCompetitorSuggestions($ids: [ID!]!, $input: CompetitorSuggestionChangeInput!) {
    updateCompetitorSuggestions(ids: $ids, input: $input) {
      ...CompetitorSuggestionFields
    }
  }
  ${SUGGESTION_FIELDS}
`;

export const DELETE_COMPETITOR_SUGGESTION = gql`
  mutation DeleteCompetitorSuggestion($id: ID!) {
    deleteCompetitorSuggestion(id: $id)
  }
`;

export const UPDATE_COMPETITOR_SETTINGS = gql`
  mutation UpdateCompetitorSettings($input: CompetitorSettingsInput!) {
    updateCompetitorSettings(input: $input) {
      ...CompetitorSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;
