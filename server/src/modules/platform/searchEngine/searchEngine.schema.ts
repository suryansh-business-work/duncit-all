export const searchEngineTypeDefs = /* GraphQL */ `
  enum SearchEngineMode {
    "Text searches are answered by OpenSearch."
    OPENSEARCH
    "Text searches run in MongoDB as they did before OpenSearch: the rollback switch."
    MONGO
  }

  enum SearchEngineIndexState {
    BUILDING
    READY
    FAILED
  }

  "A name with how often it was counted."
  type SearchEngineCount {
    name: String!
    count: Int!
  }

  "One search that took 200 ms or longer. What was typed is never kept."
  type SearchEngineSlowSearch {
    entity: String!
    ms: Int!
    at: String!
  }

  "How search has done in the server process that answered, since it started. Counts and timings only."
  type SearchEngineMetrics {
    since: String!
    searches: Int!
    per_minute: Float!
    errors: Int!
    "From 0 to 1."
    error_rate: Float!
    "Share of searches answered from the two-second cache, from 0 to 1."
    cache_hit_rate: Float!
    "Searches nothing matched exactly, answered with near spellings."
    near_matches: Int!
    "Searches that matched more records than one search may return."
    capped: Int!
    p50_ms: Float!
    p95_ms: Float!
    p99_ms: Float!
    "Searches that found nothing, by record type."
    zero_results: [SearchEngineCount!]!
    "The latest slow searches, newest first."
    slow: [SearchEngineSlowSearch!]!
    "Text searches that ran in MongoDB because their field is not indexed, as Record.field."
    not_indexed: [SearchEngineCount!]!
  }

  "The OpenSearch node this environment uses."
  type SearchEngineCluster {
    "Whether it answered just now."
    available: Boolean!
    version: String
    "green, yellow or red."
    status: String
    heap_used_percent: Int
    disk_used_percent: Int
    disk_free_bytes: Float
  }

  "The index of one record type."
  type SearchEngineIndex {
    "The record type, e.g. Club."
    entity: String!
    state: SearchEngineIndexState!
    "Whether searches of this record type are answered by OpenSearch now."
    live: Boolean!
    documents: Int!
    "Records MongoDB held when the two were last compared."
    stored: Int!
    size_bytes: Float!
    "Whether an earlier index is kept that can be put back."
    can_roll_back: Boolean!
    "A rebuild or a rollback was asked for and has not started."
    waiting: Boolean!
    built_at: String
    checked_at: String
    last_error: String
  }

  "Records OpenSearch refused, by record type."
  type SearchEngineFailure {
    entity: String!
    records: Int!
    "Records that are no longer retried by themselves."
    gave_up: Int!
    "Why the latest one was refused."
    last_error: String!
  }

  type SearchEngineOverview {
    "Whether this environment has an OpenSearch at all. False: every search runs in MongoDB."
    configured: Boolean!
    mode: SearchEngineMode!
    cluster: SearchEngineCluster!
    "When the last change was indexed or the sync last found nothing to do."
    synced_at: String
    "Seconds since synced_at; the sync reports at least every 10 seconds, so over a minute means it stopped."
    sync_age_seconds: Int
    metrics: SearchEngineMetrics!
    "Groups of words a search treats as the same."
    synonyms: [[String!]!]!
    indexes: [SearchEngineIndex!]!
    failures: [SearchEngineFailure!]!
  }

  "The same searches asked of OpenSearch and of MongoDB, on pieces of real stored values. The text is never returned."
  type SearchEngineComparison {
    entity: String!
    compared: Int!
    "Searches where the two did not find the same records."
    different: Int!
    missing: Int!
    extra: Int!
    "Average time of one search."
    opensearch_ms: Float!
    mongo_ms: Float!
  }

  extend type Query {
    "How the search engine and its indexes are doing."
    searchEngineOverview: SearchEngineOverview!
    "Check one record type's searches against MongoDB. Reads only."
    searchEngineCompare(entity: String!): SearchEngineComparison!
  }

  extend type Mutation {
    "Choose what answers text searches. Reaches every server process within a few seconds."
    setSearchEngineMode(mode: SearchEngineMode!): Boolean!
    "Replace the synonym groups: up to 200 groups of 2 to 20 words."
    setSearchEngineSynonyms(groups: [[String!]!]!): [[String!]!]!
    "Build these record types' indexes again; none given means all. Searches keep working meanwhile."
    rebuildSearchIndexes(entities: [String!]): Int!
    "Put one record type's earlier index back, brought up to date first."
    rollBackSearchIndex(entity: String!): Boolean!
    "Try every refused record again, including the ones given up on."
    retrySearchFailures: Int!
  }
`;
