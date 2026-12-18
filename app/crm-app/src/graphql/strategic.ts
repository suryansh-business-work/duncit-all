import { gql } from '@/generated/graphql';

/**
 * A lead's Strategic Network tab: the same fields, under the app's own
 * operation names, that @duncit/strategic-network sends from the portals.
 */

export const CrmAppStrategicEntityFragmentDocument = gql(`
  fragment CrmAppStrategicEntityFields on StrategicEntity {
    id
    entity_type
    name
    category
    city
    area
    address
    lat
    lng
    location_precision
    location_source
    centre_kind
    location_label
    location_verified_at
    directions_url
    onboarding_status
    crm_status
    partner_url
    crm_lead_id
    crm_url
    onboarding_url
    identity_pending
    identity_note
    quality_score
    research_status
    last_researched_at
    last_job_id
    connections
  }
`);

export const CrmAppStrategicJobFragmentDocument = gql(`
  fragment CrmAppStrategicJobFields on StrategicJob {
    id
    status
    phase
    progress
    minutes_left
    config { radius_km }
    stats {
      discovered
      verified
      duplicates
      crm_created
      crm_enriched
      pending
      connections
      outside_radius
      unconfirmed_location
    }
    notes { source message at }
    error_message
    requested_by
    scheduled
    ai_tokens
    ai_cost_usd
  }
`);

export const CrmAppStrategicScoresFragmentDocument = gql(`
  fragment CrmAppStrategicScoreFields on StrategicScoreEvidence {
    anchor { id name }
    target { ...CrmAppStrategicEntityFields }
    distance_km
    distance_approximate
    walking { distance_km minutes }
    driving { distance_km minutes }
    forward {
      score
      breakdown { factor points max reason detail verified }
      rules_version
      weights_version
      calculated_at
    }
    backward {
      score
      breakdown { factor points max reason detail verified }
      rules_version
      weights_version
      calculated_at
    }
    matching_topics
    evidence { field value quote source_url }
  }
`);

export const CrmAppStrategicLeadNetworkDocument = gql(`
  query CrmAppStrategicLeadNetwork($type: StrategicType!, $lead_id: ID!) {
    strategicLeadNetwork(type: $type, lead_id: $lead_id) { ...CrmAppStrategicEntityFields }
  }
`);

export const CrmAppStrategicEntityDocument = gql(`
  query CrmAppStrategicEntity($id: ID!) {
    strategicEntity(id: $id) { ...CrmAppStrategicEntityFields }
  }
`);

export const CrmAppStrategicResultsTableDocument = gql(`
  query CrmAppStrategicResultsTable($anchor_id: ID!, $job_id: ID, $query: TableQueryInput) {
    strategicResultsTable(anchor_id: $anchor_id, job_id: $job_id, query: $query) {
      rows {
        id
        entity { ...CrmAppStrategicEntityFields }
        past_events
        pricing {
          ticket_price
          per_person_price
          session_cost
          hourly_charge
          minimum_spend
          budget_max
        }
        capacity { min max }
        member_count
        distance_km
        distance_approximate
        driving { distance_km minutes }
        compatibility { score }
        evidence_count
      }
      total
    }
  }
`);

export const CrmAppStrategicMapNetworkDocument = gql(`
  query CrmAppStrategicMapNetwork($anchor_id: ID!, $job_id: ID, $query: TableQueryInput) {
    strategicMapNetwork(anchor_id: $anchor_id, job_id: $job_id, query: $query) {
      nodes {
        entity { id entity_type name lat lng location_precision }
        distance_km
      }
      total
      unplaced
      truncated
    }
  }
`);

/** The key the Tech portal serves for the map; the portals read the same one. */
export const CrmAppMapsKeyDocument = gql(`
  query CrmAppMapsKey {
    publicClientConfig { google_maps_api_key }
  }
`);

export const CrmAppStrategicResearchJobDocument = gql(`
  query CrmAppStrategicResearchJob($id: ID!) {
    strategicResearchJob(id: $id) { ...CrmAppStrategicJobFields }
  }
`);

export const CrmAppStrategicResearchJobsDocument = gql(`
  query CrmAppStrategicResearchJobs($anchor_id: ID!, $limit: Int) {
    strategicResearchJobs(anchor_id: $anchor_id, limit: $limit) {
      id
      config { radius_km }
      created_at
    }
  }
`);

export const CrmAppStrategicContactDocument = gql(`
  query CrmAppStrategicContact($id: ID!) {
    strategicContact(id: $id) {
      entity { ...CrmAppStrategicEntityFields }
      contacts { name role phone email whatsapp whatsapp_verified source source_url }
      website
      instagram_url
      booking_links
      last_verified_at
    }
  }
`);

export const CrmAppStrategicScoreEvidenceDocument = gql(`
  query CrmAppStrategicScoreEvidence($anchor_id: ID!, $target_id: ID!) {
    strategicScoreEvidence(anchor_id: $anchor_id, target_id: $target_id) {
      ...CrmAppStrategicScoreFields
    }
  }
`);

export const CrmAppStrategicExportDocument = gql(`
  query CrmAppStrategicExport(
    $anchor_id: ID!
    $job_id: ID
    $query: TableQueryInput
    $format: StrategicExportFormat!
  ) {
    strategicExport(anchor_id: $anchor_id, job_id: $job_id, query: $query, format: $format) {
      filename
      mime_type
      base64
      count
      total
    }
  }
`);

export const CrmAppResolveStrategicLocationDocument = gql(`
  mutation CrmAppResolveStrategicLocation($id: ID!) {
    resolveStrategicLocation(id: $id, refresh: true) { resolved }
  }
`);

export const CrmAppCancelStrategicResearchDocument = gql(`
  mutation CrmAppCancelStrategicResearch($id: ID!) {
    cancelStrategicResearch(id: $id) { id status }
  }
`);

export const CrmAppRetryStrategicResearchDocument = gql(`
  mutation CrmAppRetryStrategicResearch($id: ID!) {
    retryStrategicResearch(id: $id) { id status }
  }
`);

export const CrmAppRefreshStrategicResearchDocument = gql(`
  mutation CrmAppRefreshStrategicResearch($anchor_id: ID!, $target_id: ID) {
    refreshStrategicResearch(anchor_id: $anchor_id, target_id: $target_id) { id status }
  }
`);

export const CrmAppCalculateStrategicCompatibilityDocument = gql(`
  mutation CrmAppCalculateStrategicCompatibility($anchor_id: ID!, $target_id: ID!) {
    calculateStrategicCompatibility(anchor_id: $anchor_id, target_id: $target_id) {
      ...CrmAppStrategicScoreFields
    }
  }
`);

export const CrmAppRefreshStrategicRouteDocument = gql(`
  mutation CrmAppRefreshStrategicRoute($anchor_id: ID!, $target_id: ID!) {
    refreshStrategicRoute(anchor_id: $anchor_id, target_id: $target_id) {
      driving { minutes }
      notes
    }
  }
`);

export const CrmAppSyncStrategicCrmDocument = gql(`
  mutation CrmAppSyncStrategicCrm($id: ID!) {
    syncStrategicCrm(id: $id) { message }
  }
`);
