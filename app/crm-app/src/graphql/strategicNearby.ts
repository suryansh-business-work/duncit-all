import { gql } from '@/generated/graphql';

/**
 * A lead's Nearby tab: the same fields, under the app's own operation names,
 * that @duncit/strategic-network sends from the portals.
 */

export const CrmAppNearbyRecordFragmentDocument = gql(`
  fragment CrmAppNearbyRecordFields on StrategicNearbyRecord {
    id
    entity_type
    name
    onboarding_status
    onboarding_url
    quality_score
  }
`);

export const CrmAppNearbyCentreFragmentDocument = gql(`
  fragment CrmAppNearbyCentreFields on StrategicNearbyCentre {
    key
    group
    source
    label
    address
    city
    uses
    source_url
    lat
    lng
    precision
  }
`);

export const CrmAppNearbyMapFragmentDocument = gql(`
  fragment CrmAppNearbyMapFields on StrategicNearbyMap {
    anchor { ...CrmAppNearbyRecordFields }
    status
    centre { ...CrmAppNearbyCentreFields }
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
`);

export const CrmAppNearbyMatchFragmentDocument = gql(`
  fragment CrmAppNearbyMatchFields on StrategicNearbyMatch {
    id
    record_id
    entity_type
    name
    category
    city
    area
    address
    directions_url
    distance_km
    distance_approximate
    driving { distance_km minutes }
    walking { distance_km minutes }
    quality_score
    compatibility_score
    breakdown { factor points max reason detail verified }
    rules_version
    onboarding_status
    crm_status
    crm_tone
    assigned_to
    last_activity_at
    next_follow_up_at
    in_progress
    crm_lead_id
    partner_url
    other_leads
    has_contact
  }
`);

export const CrmAppNearbyForLeadDocument = gql(`
  query CrmAppNearbyForLead($lead_type: CrmEntityType!, $lead_id: ID!) {
    strategicNearbyForLead(lead_type: $lead_type, lead_id: $lead_id) { ...CrmAppNearbyMapFields }
  }
`);

export const CrmAppNearbyCentresDocument = gql(`
  query CrmAppNearbyCentres($anchor_id: ID!, $refresh: Boolean) {
    strategicNearbyCentres(anchor_id: $anchor_id, refresh: $refresh) {
      options { ...CrmAppNearbyCentreFields }
      instagram { handle status message }
    }
  }
`);

export const CrmAppNearbyMatchesTableDocument = gql(`
  query CrmAppNearbyMatchesTable($anchor_id: ID!, $query: TableQueryInput) {
    strategicNearbyMatchesTable(anchor_id: $anchor_id, query: $query) {
      rows { ...CrmAppNearbyMatchFields }
      total
    }
  }
`);

export const CrmAppNearbyMapPinsDocument = gql(`
  query CrmAppNearbyMapPins($anchor_id: ID!, $query: TableQueryInput) {
    strategicNearbyMapPins(anchor_id: $anchor_id, query: $query) {
      pins { record_id entity_type name lat lng distance_km }
      total
    }
  }
`);

export const CrmAppNearbyAreaUsersDocument = gql(`
  query CrmAppNearbyAreaUsers($anchor_id: ID!, $query: TableQueryInput) {
    strategicNearbyAreaUsersTable(anchor_id: $anchor_id, query: $query) {
      rows { id name username city area booked selected bookings last_booked_at }
      total
    }
  }
`);

export const CrmAppNearbyContactDocument = gql(`
  query CrmAppNearbyContact($anchor_id: ID!, $record_id: ID!) {
    strategicNearbyContact(anchor_id: $anchor_id, record_id: $record_id) {
      match { ...CrmAppNearbyMatchFields }
      contacts { name role phone email whatsapp whatsapp_verified source source_url }
      website
      instagram_url
    }
  }
`);

export const CrmAppNearbyExportDocument = gql(`
  query CrmAppNearbyExport(
    $anchor_id: ID!
    $query: TableQueryInput
    $format: StrategicExportFormat!
  ) {
    strategicNearbyExport(anchor_id: $anchor_id, query: $query, format: $format) {
      filename
      mime_type
      base64
      count
      total
    }
  }
`);

export const CrmAppNearbyShortlistsDocument = gql(`
  query CrmAppNearbyShortlists($anchor_id: ID!) {
    strategicNearbyShortlists(anchor_id: $anchor_id) {
      id
      name
      note
      created_by
      created_at
      records { id name entity_type }
    }
  }
`);

export const CrmAppFindNearbyDocument = gql(`
  mutation CrmAppFindNearby($input: StrategicNearbyInput!) {
    findStrategicNearby(input: $input) { ...CrmAppNearbyMapFields }
  }
`);

export const CrmAppRefreshNearbyDocument = gql(`
  mutation CrmAppRefreshNearby($anchor_id: ID!) {
    refreshStrategicNearby(anchor_id: $anchor_id) { ...CrmAppNearbyMapFields }
  }
`);

export const CrmAppMeasureNearbyDocument = gql(`
  mutation CrmAppMeasureNearby($anchor_id: ID!, $record_ids: [ID!]!) {
    measureStrategicNearby(anchor_id: $anchor_id, record_ids: $record_ids) { notes }
  }
`);

export const CrmAppReadNearbyPdfDocument = gql(`
  mutation CrmAppReadNearbyPdf($anchor_id: ID!, $base64: String!) {
    readStrategicNearbyPdf(anchor_id: $anchor_id, base64: $base64) {
      rows {
        record { id name entity_type }
        distance_km
        inside_radius
        in_list
      }
      unmatched
      unmatched_total
    }
  }
`);

export const CrmAppSaveNearbyShortlistDocument = gql(`
  mutation CrmAppSaveNearbyShortlist($input: StrategicNearbyShortlistInput!) {
    saveStrategicNearbyShortlist(input: $input) { id }
  }
`);

export const CrmAppDeleteNearbyShortlistDocument = gql(`
  mutation CrmAppDeleteNearbyShortlist($id: ID!) {
    deleteStrategicShortlist(id: $id)
  }
`);
