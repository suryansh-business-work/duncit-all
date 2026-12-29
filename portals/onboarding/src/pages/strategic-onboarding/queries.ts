import { gql } from '@apollo/client';
import type { StrategicNearbyAnchor, StrategicNearbyRecord, StrategicNearbySettings } from '@duncit/gql-types';

/** What the Strategic Onboarding page asks for beyond the shared nearby mapping: its partner tables and the automatic update. */

export type NearbyAnchorRow = Pick<StrategicNearbyAnchor, 'status' | 'centre_label' | 'centre_source' | 'radius_km' | 'total' | 'level' | 'users' | 'refreshed_at'> & {
  record: Pick<StrategicNearbyRecord, 'id' | 'name' | 'category' | 'city' | 'area' | 'onboarding_status' | 'partner_url' | 'crm_url'>;
};
export type NearbySettings = Omit<StrategicNearbySettings, '__typename' | 'last_started_at' | 'updated_by'>;

export const NEARBY_ANCHORS_TABLE = gql`
  query StrategicNearbyAnchorsTable($type: StrategicType!, $query: TableQueryInput) {
    strategicNearbyAnchorsTable(type: $type, query: $query) {
      rows {
        record {
          id
          name
          category
          city
          area
          onboarding_status
          partner_url
          crm_url
        }
        status
        centre_label
        centre_source
        radius_km
        total
        level
        users
        refreshed_at
      }
      total
    }
  }
`;

const SETTINGS = gql`
  fragment NearbySettingsFields on StrategicNearbySettings {
    auto_refresh
    every_days
    run_time
    default_radius_km
    target_hosts
    target_venues
    target_users
    next_run_at
    running
    last_finished_at
    last_mapped
    last_failed
  }
`;

export const NEARBY_SETTINGS = gql`
  query StrategicNearbySettings {
    strategicNearbySettings {
      ...NearbySettingsFields
    }
  }
  ${SETTINGS}
`;

export const UPDATE_NEARBY_SETTINGS = gql`
  mutation UpdateStrategicNearbySettings($input: StrategicNearbySettingsInput!) {
    updateStrategicNearbySettings(input: $input) {
      ...NearbySettingsFields
    }
  }
  ${SETTINGS}
`;
