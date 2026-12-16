import { gql } from '@/generated/graphql';

/**
 * Talking from this app (in-app calling through Vobiz) — the CRM portal's
 * operations. Kept apart from the call line's documents on purpose: a server
 * that does not know these yet fails only these, and the app rings the agent's
 * phone as before.
 */
export const CrmAppInAppCallingDocument = gql(`
  query CrmAppInAppCalling {
    crmCallSetup {
      in_app_available
    }
  }
`);

export const CrmAppStartInAppCallDocument = gql(`
  mutation CrmAppStartInAppCall(
    $entity_type: CommsLogEntity!
    $id: ID!
    $contact_number: String!
    $contact_name: String
    $provider: CallProvider
    $talk_from: CrmTalkFrom
  ) {
    startCrmPortalCall(
      entity_type: $entity_type
      id: $id
      contact_number: $contact_number
      contact_name: $contact_name
      provider: $provider
      talk_from: $talk_from
    ) {
      ok
      message
      code
      log_id
    }
  }
`);

/** A short-lived calling token for the signed-in agent only. */
export const CrmAppVoipTokenDocument = gql(`
  query CrmAppVoipToken {
    crmVoipToken {
      ok
      message
      code
      token
      expires_at
    }
  }
`);

export const CrmAppReportVoipStatusDocument = gql(`
  mutation CrmAppReportVoipStatus($platform: CrmVoipPlatform!, $registered: Boolean!, $error: String) {
    reportCrmVoipStatus(platform: $platform, registered: $registered, error: $error)
  }
`);
