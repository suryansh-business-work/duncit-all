import { gql } from '@apollo/client';

/** Every Strategic Onboarding operation the portals send. Fields are only what a screen shows. */

const ENTITY = gql`
  fragment StrategicEntityFields on StrategicEntity {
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
`;

const ROUTE = gql`
  fragment StrategicRouteFields on StrategicRoute {
    distance_km
    minutes
  }
`;

const COMPATIBILITY = gql`
  fragment StrategicCompatibilityFields on StrategicCompatibility {
    score
    breakdown {
      factor
      points
      max
      reason
      detail
      verified
    }
    rules_version
    weights_version
    calculated_at
  }
`;

const JOB = gql`
  fragment StrategicJobFields on StrategicJob {
    id
    anchor_id
    anchor_name
    status
    phase
    progress
    minutes_left
    config {
      radius_km
      targets
    }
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
    notes {
      source
      message
      at
    }
    error_message
    requested_by
    scheduled
    ai_tokens
    ai_cost_usd
    created_at
    finished_at
  }
`;

const SCORE_EVIDENCE = gql`
  fragment StrategicScoreEvidenceFields on StrategicScoreEvidence {
    anchor {
      ...StrategicEntityFields
    }
    target {
      ...StrategicEntityFields
    }
    distance_km
    distance_approximate
    walking {
      ...StrategicRouteFields
    }
    driving {
      ...StrategicRouteFields
    }
    forward {
      ...StrategicCompatibilityFields
    }
    backward {
      ...StrategicCompatibilityFields
    }
    matching_topics
    evidence {
      field
      value
      quote
      source_url
      source_type
      read_at
    }
  }
  ${ENTITY}
  ${ROUTE}
  ${COMPATIBILITY}
`;

export const STRATEGIC_ENTITY = gql`
  query StrategicEntity($id: ID!) {
    strategicEntity(id: $id) {
      ...StrategicEntityFields
    }
  }
  ${ENTITY}
`;

export const STRATEGIC_LEAD_NETWORK = gql`
  query StrategicLeadNetwork($type: StrategicType!, $lead_id: ID!) {
    strategicLeadNetwork(type: $type, lead_id: $lead_id) {
      ...StrategicEntityFields
    }
  }
  ${ENTITY}
`;

export const STRATEGIC_USER_NETWORK = gql`
  query StrategicUserNetwork($user_id: ID!) {
    strategicUserNetwork(user_id: $user_id) {
      ...StrategicEntityFields
    }
  }
  ${ENTITY}
`;

export const STRATEGIC_RESULTS_TABLE = gql`
  query StrategicResultsTable($anchor_id: ID!, $job_id: ID, $query: TableQueryInput) {
    strategicResultsTable(anchor_id: $anchor_id, job_id: $job_id, query: $query) {
      rows {
        id
        entity {
          ...StrategicEntityFields
        }
        past_events
        pricing {
          ticket_price
          per_person_price
          session_cost
          hourly_charge
          minimum_spend
          budget_max
        }
        capacity {
          min
          max
        }
        member_count
        distance_km
        distance_approximate
        driving {
          ...StrategicRouteFields
        }
        compatibility {
          score
        }
        evidence_count
      }
      total
    }
  }
  ${ENTITY}
  ${ROUTE}
`;

export const STRATEGIC_MAP_NETWORK = gql`
  query StrategicMapNetwork($anchor_id: ID!, $job_id: ID, $query: TableQueryInput) {
    strategicMapNetwork(anchor_id: $anchor_id, job_id: $job_id, query: $query) {
      nodes {
        entity {
          id
          entity_type
          name
          lat
          lng
          location_precision
        }
        distance_km
      }
      total
      unplaced
      truncated
    }
  }
`;

export const STRATEGIC_RESEARCH_JOB = gql`
  query StrategicResearchJob($id: ID!) {
    strategicResearchJob(id: $id) {
      ...StrategicJobFields
    }
  }
  ${JOB}
`;

export const STRATEGIC_RESEARCH_JOBS = gql`
  query StrategicResearchJobs($anchor_id: ID!, $limit: Int) {
    strategicResearchJobs(anchor_id: $anchor_id, limit: $limit) {
      id
      status
      config {
        radius_km
      }
      created_at
    }
  }
`;

export const STRATEGIC_CONTACT = gql`
  query StrategicContact($id: ID!) {
    strategicContact(id: $id) {
      entity {
        ...StrategicEntityFields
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
      booking_links
      last_verified_at
    }
  }
  ${ENTITY}
`;

export const STRATEGIC_SCORE_EVIDENCE = gql`
  query StrategicScoreEvidence($anchor_id: ID!, $target_id: ID!) {
    strategicScoreEvidence(anchor_id: $anchor_id, target_id: $target_id) {
      ...StrategicScoreEvidenceFields
    }
  }
  ${SCORE_EVIDENCE}
`;

export const STRATEGIC_EXPORT = gql`
  query StrategicExport($anchor_id: ID!, $job_id: ID, $query: TableQueryInput, $format: StrategicExportFormat!) {
    strategicExport(anchor_id: $anchor_id, job_id: $job_id, query: $query, format: $format) {
      filename
      mime_type
      base64
      count
      total
    }
  }
`;

export const RESOLVE_STRATEGIC_LOCATION = gql`
  mutation ResolveStrategicLocation($id: ID!, $refresh: Boolean) {
    resolveStrategicLocation(id: $id, refresh: $refresh) {
      entity {
        ...StrategicEntityFields
      }
      resolved
    }
  }
  ${ENTITY}
`;

export const CANCEL_STRATEGIC_RESEARCH = gql`
  mutation CancelStrategicResearch($id: ID!) {
    cancelStrategicResearch(id: $id) {
      ...StrategicJobFields
    }
  }
  ${JOB}
`;

export const RETRY_STRATEGIC_RESEARCH = gql`
  mutation RetryStrategicResearch($id: ID!) {
    retryStrategicResearch(id: $id) {
      ...StrategicJobFields
    }
  }
  ${JOB}
`;

export const REFRESH_STRATEGIC_RESEARCH = gql`
  mutation RefreshStrategicResearch($anchor_id: ID!, $target_id: ID) {
    refreshStrategicResearch(anchor_id: $anchor_id, target_id: $target_id) {
      ...StrategicJobFields
    }
  }
  ${JOB}
`;

export const CALCULATE_STRATEGIC_COMPATIBILITY = gql`
  mutation CalculateStrategicCompatibility($anchor_id: ID!, $target_id: ID!) {
    calculateStrategicCompatibility(anchor_id: $anchor_id, target_id: $target_id) {
      ...StrategicScoreEvidenceFields
    }
  }
  ${SCORE_EVIDENCE}
`;

export const REFRESH_STRATEGIC_ROUTE = gql`
  mutation RefreshStrategicRoute($anchor_id: ID!, $target_id: ID!) {
    refreshStrategicRoute(anchor_id: $anchor_id, target_id: $target_id) {
      walking {
        ...StrategicRouteFields
      }
      driving {
        ...StrategicRouteFields
      }
      notes
    }
  }
  ${ROUTE}
`;

export const SYNC_STRATEGIC_CRM = gql`
  mutation SyncStrategicCrm($id: ID!) {
    syncStrategicCrm(id: $id) {
      outcome
      message
    }
  }
`;

export const STRATEGIC_ENTITY_FRAGMENT = ENTITY;
export const STRATEGIC_JOB_FRAGMENT = JOB;
