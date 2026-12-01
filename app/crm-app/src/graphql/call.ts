import { gql } from '@/generated/graphql';

/**
 * The CRM call line — the CRM portal's call window operations: whether a call
 * can be placed and from which numbers, placing it (Twilio rings the agent's
 * phone and joins the lead in, recorded and transcribed), mute / hold / end,
 * the live call with its transcript so far, and a status re-sync from Twilio.
 */
export const CrmAppCallSetupDocument = gql(`
  query CrmAppCallSetup {
    crmCallSetup {
      configured
      missing
      from_number
      agent_number
      agent_source
      recording_enabled
      live_transcription
      can_configure
    }
  }
`);

export const CrmAppStartCallDocument = gql(`
  mutation CrmAppStartCall(
    $entity_type: CommsLogEntity!
    $id: ID!
    $contact_number: String!
    $contact_name: String
  ) {
    startCrmPortalCall(
      entity_type: $entity_type
      id: $id
      contact_number: $contact_number
      contact_name: $contact_name
    ) {
      ok
      message
      code
      log_id
    }
  }
`);

/** The AI Call sheet: the active Static Content to speak from, the number it calls from, and the call line's setup. */
export const CrmAppAiCallSetupDocument = gql(`
  query CrmAppAiCallSetup {
    crmCallPrompts(filter: { is_active: true }) { id name language }
    crmCallFromNumber
    crmCallSetup { missing can_configure }
  }
`);

export const CrmAppStartAiCallDocument = gql(`
  mutation CrmAppStartAiCall(
    $entity_type: CommsLogEntity!
    $id: ID!
    $contact_number: String!
    $prompt_id: ID!
    $voice: String
    $contact_name: String
  ) {
    startCrmAiCall(
      entity_type: $entity_type
      id: $id
      contact_number: $contact_number
      prompt_id: $prompt_id
      voice: $voice
      contact_name: $contact_name
    ) {
      ok
      message
      code
      log_id
    }
  }
`);

export const CrmAppControlCallDocument = gql(`
  mutation CrmAppControlCall($log_id: ID!, $action: CrmCallAction!) {
    controlCrmCall(log_id: $log_id, action: $action) {
      ok
      message
      status
      muted
      on_hold
    }
  }
`);

export const CrmAppActiveCallDocument = gql(`
  query CrmAppActiveCall {
    myActiveCrmCall {
      id
      entity_type
      entity_id
      contact_name
      contact_value
      status
      answered_at
      muted
      on_hold
      transcript_segments { seq speaker text at }
    }
  }
`);

export const CrmAppReconcileCallDocument = gql(`
  mutation CrmAppReconcileCall($log_id: ID!) {
    reconcileCrmCall(log_id: $log_id) {
      ok
      status
    }
  }
`);

/* A contact called through a comms provider (the portal's Contacts tab): each kind has its own
   mutation; creator and community leads share one that takes the kind. */

export const CrmAppCallVenueContactDocument = gql(`
  mutation CrmAppCallVenueContact($id: ID!, $contact_number: String!, $provider_id: ID) {
    callVenueLeadContact(id: $id, contact_number: $contact_number, provider_id: $provider_id) { ok message }
  }
`);

export const CrmAppCallHostContactDocument = gql(`
  mutation CrmAppCallHostContact($id: ID!, $contact_number: String!, $provider_id: ID) {
    callHostLeadContact(id: $id, contact_number: $contact_number, provider_id: $provider_id) { ok message }
  }
`);

export const CrmAppCallEcommContactDocument = gql(`
  mutation CrmAppCallEcommContact($id: ID!, $contact_number: String!, $provider_id: ID) {
    callEcommLeadContact(id: $id, contact_number: $contact_number, provider_id: $provider_id) { ok message }
  }
`);

export const CrmAppCallProspectContactDocument = gql(`
  mutation CrmAppCallProspectContact($entity_type: CrmProspectEntity!, $id: ID!, $contact_number: String!, $provider_id: ID) {
    callCrmLeadContact(entity_type: $entity_type, id: $id, contact_number: $contact_number, provider_id: $provider_id) { ok message }
  }
`);
