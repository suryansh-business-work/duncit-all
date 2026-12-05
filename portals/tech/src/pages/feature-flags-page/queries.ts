import { gql } from '@apollo/client';

export const QUERY = gql`
  query FeatureFlags {
    featureFlags {
      id
      key
      name
      description
      enabled
      is_system
      parent_key
      effective_enabled
      updated_at
    }
  }
`;

/** Server-side table page (search/sort/filter/paginate) for the flags table. */
export const FLAGS_TABLE = gql`
  query FeatureFlagsTable($query: TableQueryInput) {
    featureFlagsTable(query: $query) {
      total
      rows {
        id
        key
        name
        description
        enabled
        is_system
        parent_key
        effective_enabled
        updated_at
      }
    }
  }
`;

export interface FeatureFlagRow {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  is_system: boolean;
  /** The group flag this one sits under; null for a group or a loose flag. */
  parent_key: string | null;
  /** On right now: its own switch AND its group's. */
  effective_enabled: boolean;
  updated_at: string;
}
export const SET_FLAG = gql`
  mutation SetFlag($flag_id: ID!, $enabled: Boolean!) {
    setFeatureFlag(flag_id: $flag_id, enabled: $enabled) {
      id
      enabled
    }
  }
`;
export const CREATE_FLAG = gql`
  mutation CreateFlag($input: CreateFeatureFlagInput!) {
    createFeatureFlag(input: $input) {
      id
    }
  }
`;
export const UPDATE_FLAG = gql`
  mutation UpdateFlag($flag_id: ID!, $input: UpdateFeatureFlagInput!) {
    updateFeatureFlag(flag_id: $flag_id, input: $input) {
      id
    }
  }
`;
export const DELETE_FLAG = gql`
  mutation DeleteFlag($flag_id: ID!) {
    deleteFeatureFlag(flag_id: $flag_id)
  }
`;

/** Restore flags from an exported file — matched on key, so ids never travel. */
export const IMPORT_FLAGS = gql`
  mutation ImportFeatureFlags($flags: [ImportFeatureFlagInput!]!) {
    importFeatureFlags(flags: $flags) {
      created
      updated
      skipped
    }
  }
`;

export interface FlagImportResult {
  created: string[];
  updated: string[];
  skipped: string[];
}

export interface FlagEdit {
  id?: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  /** Group key, or '' for none. */
  parent_key: string;
  /** A system flag's group is fixed by the platform. */
  is_system?: boolean;
}

export const blankFlag: FlagEdit = { key: '', name: '', description: '', enabled: false, parent_key: '' };
