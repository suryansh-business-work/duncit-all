import { gql } from '@apollo/client';

/**
 * Talking from this browser (in-app calling through Vobiz). Kept apart from
 * CRM_CALL_SETUP and START_CRM_PORTAL_CALL on purpose: a server that does not
 * know these fields yet fails only these operations, and the call dialog falls
 * back to ringing the agent's phone.
 */
export const CRM_IN_APP_CALLING = gql`
  query CrmInAppCalling {
    crmCallSetup {
      in_app_available
    }
  }
`;

export const START_CRM_IN_APP_CALL = gql`
  mutation StartCrmInAppCall(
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
      external_id
    }
  }
`;

/** A short-lived calling token for the signed-in agent only. */
export const CRM_VOIP_TOKEN = gql`
  query CrmVoipToken {
    crmVoipToken {
      ok
      message
      code
      token
      expires_at
    }
  }
`;

export const REPORT_CRM_VOIP_STATUS = gql`
  mutation ReportCrmVoipStatus($platform: CrmVoipPlatform!, $registered: Boolean!, $error: String) {
    reportCrmVoipStatus(platform: $platform, registered: $registered, error: $error)
  }
`;

export interface CrmVoipToken {
  ok: boolean;
  message: string;
  code: string | null;
  token: string | null;
  expires_at: string | null;
}
