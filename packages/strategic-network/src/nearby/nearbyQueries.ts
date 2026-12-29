import { gql } from '@apollo/client';

/** Every Strategic Nearby Mapping operation the portals send. Fields are only what a screen shows. */

const RECORD = gql`
  fragment NearbyRecordFields on StrategicNearbyRecord {
    id
    entity_type
    name
    category
    city
    area
    onboarding_status
    partner_url
    crm_lead_id
    crm_url
    onboarding_url
    quality_score
  }
`;

const CENTRE = gql`
  fragment NearbyCentreFields on StrategicNearbyCentre {
    key
    group
    source
    label
    address
    city
    uses
    source_url
    is_private
    lat
    lng
    precision
    selected
  }
`;

const MAP = gql`
  fragment NearbyMapFields on StrategicNearbyMap {
    anchor {
      ...NearbyRecordFields
    }
    status
    location_verified
    centre {
      ...NearbyCentreFields
    }
    radius_km
    types
    total
    hosts
    venues
    creators
    communities
    in_progress
    crm_statuses
    categories
    truncated
    refreshed_at
    refreshed_by
    next_refresh_at
    can_manage
    area {
      level
      levels
      hosts
      venues
      host_leads
      venue_leads
      users
      booked_users
      selected_users
      city_only_users
      city_only_city
      target_hosts
      target_venues
      target_users
      counted_at
    }
  }
  ${RECORD}
  ${CENTRE}
`;

const MATCH = gql`
  fragment NearbyMatchFields on StrategicNearbyMatch {
    id
    record_id
    entity_type
    name
    category
    city
    area
    address
    lat
    lng
    location_precision
    directions_url
    distance_km
    distance_approximate
    driving {
      distance_km
      minutes
    }
    walking {
      distance_km
      minutes
    }
    quality_score
    compatibility_score
    breakdown {
      factor
      points
      max
      reason
      detail
      verified
    }
    rules_version
    onboarding_status
    crm_status
    crm_tone
    assigned_to
    last_activity_at
    next_follow_up_at
    in_progress
    crm_lead_id
    crm_url
    partner_url
    other_leads
    has_contact
  }
`;

export const NEARBY_MAP = gql`
  query StrategicNearbyMap($anchor_id: ID!) {
    strategicNearbyMap(anchor_id: $anchor_id) {
      ...NearbyMapFields
    }
  }
  ${MAP}
`;

export const NEARBY_FOR_LEAD = gql`
  query StrategicNearbyForLead($lead_type: CrmEntityType!, $lead_id: ID!) {
    strategicNearbyForLead(lead_type: $lead_type, lead_id: $lead_id) {
      ...NearbyMapFields
    }
  }
  ${MAP}
`;

export const NEARBY_CENTRES = gql`
  query StrategicNearbyCentres($anchor_id: ID!, $refresh: Boolean) {
    strategicNearbyCentres(anchor_id: $anchor_id, refresh: $refresh) {
      options {
        ...NearbyCentreFields
      }
      instagram {
        handle
        status
        message
      }
    }
  }
  ${CENTRE}
`;

export const NEARBY_MATCHES_TABLE = gql`
  query StrategicNearbyMatchesTable($anchor_id: ID!, $query: TableQueryInput) {
    strategicNearbyMatchesTable(anchor_id: $anchor_id, query: $query) {
      rows {
        ...NearbyMatchFields
      }
      total
    }
  }
  ${MATCH}
`;

export const NEARBY_MAP_PINS = gql`
  query StrategicNearbyMapPins($anchor_id: ID!, $query: TableQueryInput) {
    strategicNearbyMapPins(anchor_id: $anchor_id, query: $query) {
      pins {
        record_id
        entity_type
        name
        lat
        lng
        distance_km
      }
      total
    }
  }
`;

export const NEARBY_AREA_USERS = gql`
  query StrategicNearbyAreaUsersTable($anchor_id: ID!, $query: TableQueryInput) {
    strategicNearbyAreaUsersTable(anchor_id: $anchor_id, query: $query) {
      rows {
        id
        name
        username
        city
        area
        booked
        selected
        bookings
        last_booked_at
      }
      total
    }
  }
`;

export const NEARBY_CONTACT = gql`
  query StrategicNearbyContact($anchor_id: ID!, $record_id: ID!) {
    strategicNearbyContact(anchor_id: $anchor_id, record_id: $record_id) {
      match {
        ...NearbyMatchFields
      }
      contacts {
        name
        role
        phone
        email
        whatsapp
        whatsapp_verified
        source
        source_url
      }
      website
      instagram_url
    }
  }
  ${MATCH}
`;

export const NEARBY_EXPORT = gql`
  query StrategicNearbyExport($anchor_id: ID!, $query: TableQueryInput, $format: StrategicExportFormat!) {
    strategicNearbyExport(anchor_id: $anchor_id, query: $query, format: $format) {
      filename
      mime_type
      base64
      count
      total
    }
  }
`;

export const NEARBY_SHORTLISTS = gql`
  query StrategicNearbyShortlists($anchor_id: ID!) {
    strategicNearbyShortlists(anchor_id: $anchor_id) {
      id
      name
      note
      created_by
      created_at
      records {
        id
        name
        entity_type
      }
    }
  }
`;

export const FIND_NEARBY = gql`
  mutation FindStrategicNearby($input: StrategicNearbyInput!) {
    findStrategicNearby(input: $input) {
      ...NearbyMapFields
    }
  }
  ${MAP}
`;

export const REFRESH_NEARBY = gql`
  mutation RefreshStrategicNearby($anchor_id: ID!) {
    refreshStrategicNearby(anchor_id: $anchor_id) {
      ...NearbyMapFields
    }
  }
  ${MAP}
`;

export const MEASURE_NEARBY = gql`
  mutation MeasureStrategicNearby($anchor_id: ID!, $record_ids: [ID!]!) {
    measureStrategicNearby(anchor_id: $anchor_id, record_ids: $record_ids) {
      notes
    }
  }
`;

export const READ_NEARBY_PDF = gql`
  mutation ReadStrategicNearbyPdf($anchor_id: ID!, $base64: String!) {
    readStrategicNearbyPdf(anchor_id: $anchor_id, base64: $base64) {
      rows {
        record {
          ...NearbyRecordFields
        }
        matched_by
        distance_km
        inside_radius
        in_list
      }
      unmatched
      unmatched_total
    }
  }
  ${RECORD}
`;

export const SAVE_NEARBY_SHORTLIST = gql`
  mutation SaveStrategicNearbyShortlist($input: StrategicNearbyShortlistInput!) {
    saveStrategicNearbyShortlist(input: $input) {
      id
    }
  }
`;

export const DELETE_NEARBY_SHORTLIST = gql`
  mutation DeleteStrategicShortlist($id: ID!) {
    deleteStrategicShortlist(id: $id)
  }
`;
