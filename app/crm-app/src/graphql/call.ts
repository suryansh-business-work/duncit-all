import { gql } from '@/generated/graphql';

/**
 * The CRM call line — the CRM portal's call window operations: whether a call
 * can be placed, through which carrier (Twilio or Vobiz) and from which
 * numbers, placing it (the carrier rings the agent's phone and joins the lead
 * in, recorded and transcribed), mute / hold / end, the live call with its
 * transcript so far, and a status re-sync from the carrier.
 */
export const CrmAppCallProviderFields = gql(`
  fragment CrmAppCallProvider on CrmCallProviderSetup {
    provider
    configured
    missing
    from_number
    recording_enabled
    live_transcription
    supports_hold
    realtime_ai
  }
`);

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
      provider
      providers { ...CrmAppCallProvider }
    }
  }
`);

export const CrmAppStartCallDocument = gql(`
  mutation CrmAppStartCall(
    $entity_type: CommsLogEntity!
    $id: ID!
    $contact_number: String!
    $contact_name: String
    $provider: CallProvider
  ) {
    startCrmPortalCall(
      entity_type: $entity_type
      id: $id
      contact_number: $contact_number
      contact_name: $contact_name
      provider: $provider
    ) {
      ok
      message
      code
      log_id
    }
  }
`);

/**
 * The AI Call sheet: the active Static Content to speak from, the number it
 * calls from, the carriers it can call through, and the real-time voices.
 */
export const CrmAppAiCallSetupDocument = gql(`
  query CrmAppAiCallSetup {
    crmCallPrompts(filter: { is_active: true }) { id name language }
    crmCallFromNumber
    crmCallSetup { configured missing can_configure provider providers { ...CrmAppCallProvider } }
    crmAiCallOptions { realtime_available stt_model tts_model voices default_voice }
  }
`);

/**
 * The chat models switched on in the Tech portal (the portal's ModelSelect).
 * Its own query: the server lets only AI and Tech managers read it, and the
 * sheet works without it (the default model).
 */
export const CrmAppAiModelOptionsDocument = gql(`
  query CrmAppAiModelOptions {
    openAiModelOptions(kind: CHAT) { default_model options { id } }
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
    $provider: CallProvider
    $ai_model: String
  ) {
    startCrmAiCall(
      entity_type: $entity_type
      id: $id
      contact_number: $contact_number
      prompt_id: $prompt_id
      voice: $voice
      contact_name: $contact_name
      provider: $provider
      ai_model: $ai_model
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
      call_phase
      direction
      muted
      on_hold
      call_provider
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
