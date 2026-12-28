import { gql } from '@apollo/client';

export const SEARCH_ENGINE_OVERVIEW = gql`
  query SearchEngineOverview {
    searchEngineOverview {
      configured
      mode
      cluster { available version status heap_used_percent disk_used_percent disk_free_bytes }
      synced_at
      sync_age_seconds
      metrics {
        since searches per_minute errors error_rate cache_hit_rate near_matches capped p50_ms p95_ms p99_ms
        zero_results { name count }
        slow { entity ms at }
        not_indexed { name count }
      }
      synonyms
      indexes { entity state live documents stored size_bytes can_roll_back waiting built_at checked_at last_error }
      failures { entity records gave_up last_error }
    }
  }
`;

export const SEARCH_ENGINE_COMPARE = gql`
  query SearchEngineCompare($entity: String!) {
    searchEngineCompare(entity: $entity) { entity compared different missing extra opensearch_ms mongo_ms }
  }
`;

export const SET_SEARCH_ENGINE_MODE = gql`
  mutation SetSearchEngineMode($mode: SearchEngineMode!) {
    setSearchEngineMode(mode: $mode)
  }
`;

export const SET_SEARCH_ENGINE_SYNONYMS = gql`
  mutation SetSearchEngineSynonyms($groups: [[String!]!]!) {
    setSearchEngineSynonyms(groups: $groups)
  }
`;

export const REBUILD_SEARCH_INDEXES = gql`
  mutation RebuildSearchIndexes($entities: [String!]) {
    rebuildSearchIndexes(entities: $entities)
  }
`;

export const ROLL_BACK_SEARCH_INDEX = gql`
  mutation RollBackSearchIndex($entity: String!) {
    rollBackSearchIndex(entity: $entity)
  }
`;

export const RETRY_SEARCH_FAILURES = gql`
  mutation RetrySearchFailures {
    retrySearchFailures
  }
`;

export type SearchEngineMode = 'OPENSEARCH' | 'MONGO';

export interface SearchEngineCount {
  name: string;
  count: number;
}

export interface SearchEngineSlowSearch {
  entity: string;
  ms: number;
  at: string;
}

export interface SearchEngineIndex {
  entity: string;
  state: 'BUILDING' | 'READY' | 'FAILED';
  live: boolean;
  documents: number;
  stored: number;
  size_bytes: number;
  can_roll_back: boolean;
  waiting: boolean;
  built_at: string | null;
  checked_at: string | null;
  last_error: string | null;
}

export interface SearchEngineFailure {
  entity: string;
  records: number;
  gave_up: number;
  last_error: string;
}

export interface SearchEngineComparison {
  entity: string;
  compared: number;
  different: number;
  missing: number;
  extra: number;
  opensearch_ms: number;
  mongo_ms: number;
}

export interface SearchEngineOverview {
  configured: boolean;
  mode: SearchEngineMode;
  cluster: {
    available: boolean;
    version: string | null;
    status: string | null;
    heap_used_percent: number | null;
    disk_used_percent: number | null;
    disk_free_bytes: number | null;
  };
  synced_at: string | null;
  sync_age_seconds: number | null;
  metrics: {
    since: string;
    searches: number;
    per_minute: number;
    errors: number;
    error_rate: number;
    cache_hit_rate: number;
    near_matches: number;
    capped: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    zero_results: SearchEngineCount[];
    slow: SearchEngineSlowSearch[];
    not_indexed: SearchEngineCount[];
  };
  synonyms: string[][];
  indexes: SearchEngineIndex[];
  failures: SearchEngineFailure[];
}

/** The sync reports at least every ten seconds; past this it has stopped. */
export const SYNC_STOPPED_SECONDS = 60;

export const percentOf = (share: number): string => `${Math.round(share * 1000) / 10}%`;
