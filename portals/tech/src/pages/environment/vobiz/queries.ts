import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  CrmVoipAgent,
  TelephonyApp,
  TelephonyAppInput,
  TelephonyFieldChange,
  TelephonyHook,
  TelephonyNumber,
  TelephonyProbeCheck,
  TelephonyPushPreview,
} from '@duncit/gql-types';

export type AppHook = Pick<TelephonyHook, 'path' | 'method' | 'override_url' | 'url'>;

/** One application as the Vobiz screen shows it. */
export type AppRow = Pick<
  TelephonyApp,
  | 'id'
  | 'purpose'
  | 'label'
  | 'name'
  | 'remote_app_id'
  | 'attached_numbers'
  | 'recording_enabled'
  | 'stream_enabled'
  | 'ai_prompt_id'
  | 'sync_status'
  | 'last_synced_at'
  | 'sync_message'
> & { answer: AppHook; hangup: AppHook; fallback: AppHook };

export interface AppsView {
  env: string;
  base_url: string;
  apps: AppRow[];
}

export type NumberRow = Pick<TelephonyNumber, 'number' | 'remote_app_id' | 'app_id' | 'app_name'>;
export type ProbeCheck = Pick<TelephonyProbeCheck, 'name' | 'url' | 'ok' | 'status' | 'message'>;
export type FieldChange = Pick<TelephonyFieldChange, 'field' | 'local' | 'remote'>;
export type PushPreview = Pick<TelephonyPushPreview, 'env' | 'creates' | 'problem' | 'production_warning'> & { changes: FieldChange[] };

const APPS_FIELDS = gql`
  fragment TelephonyAppsView on TelephonyApps {
    env
    base_url
    apps {
      ...TelephonyAppRow
    }
  }
  fragment TelephonyAppRow on TelephonyApp {
    id
    purpose
    label
    name
    remote_app_id
    answer {
      path
      method
      override_url
      url
    }
    hangup {
      path
      method
      override_url
      url
    }
    fallback {
      path
      method
      override_url
      url
    }
    attached_numbers
    recording_enabled
    stream_enabled
    ai_prompt_id
    sync_status
    last_synced_at
    sync_message
  }
`;

export const TELEPHONY_APPS: TypedDocumentNode<{ telephonyApps: AppsView }> = gql`
  query TelephonyApps {
    telephonyApps {
      ...TelephonyAppsView
    }
  }
  ${APPS_FIELDS}
`;

export const TELEPHONY_NUMBERS: TypedDocumentNode<{ telephonyNumbers: NumberRow[] }> = gql`
  query TelephonyNumbers {
    telephonyNumbers {
      number
      remote_app_id
      app_id
      app_name
    }
  }
`;

export const PREVIEW_TELEPHONY_APP: TypedDocumentNode<{ previewTelephonyApp: PushPreview }, { id: string }> = gql`
  query PreviewTelephonyApp($id: ID!) {
    previewTelephonyApp(id: $id) {
      env
      creates
      problem
      production_warning
      changes {
        field
        local
        remote
      }
    }
  }
`;

export const TEST_TELEPHONY_APP: TypedDocumentNode<{ testTelephonyApp: { ok: boolean; checks: ProbeCheck[] } }, { id: string }> = gql`
  query TestTelephonyApp($id: ID!) {
    testTelephonyApp(id: $id) {
      ok
      checks {
        name
        url
        ok
        status
        message
      }
    }
  }
`;

export const SAVE_TELEPHONY_APP: TypedDocumentNode<{ saveTelephonyApp: Pick<AppRow, 'id'> }, { input: TelephonyAppInput }> = gql`
  mutation SaveTelephonyApp($input: TelephonyAppInput!) {
    saveTelephonyApp(input: $input) {
      id
    }
  }
`;

export const IMPORT_TELEPHONY_APPS: TypedDocumentNode<{ importTelephonyApps: { imported: number; created: number } }> = gql`
  mutation ImportTelephonyApps {
    importTelephonyApps {
      imported
      created
    }
  }
`;

export const CHECK_TELEPHONY_APPS: TypedDocumentNode<{ checkTelephonyApps: AppsView }> = gql`
  mutation CheckTelephonyApps {
    checkTelephonyApps {
      ...TelephonyAppsView
    }
  }
  ${APPS_FIELDS}
`;

export const PUSH_TELEPHONY_APP: TypedDocumentNode<{ pushTelephonyApp: Pick<AppRow, 'id' | 'sync_status'> }, { id: string; confirm: boolean }> = gql`
  mutation PushTelephonyApp($id: ID!, $confirm: Boolean) {
    pushTelephonyApp(id: $id, confirm: $confirm) {
      id
      sync_status
    }
  }
`;

export const ATTACH_TELEPHONY_NUMBER: TypedDocumentNode<{ attachTelephonyNumber: NumberRow[] }, { number: string; app_id: string; confirm: boolean }> = gql`
  mutation AttachTelephonyNumber($number: String!, $app_id: ID!, $confirm: Boolean) {
    attachTelephonyNumber(number: $number, app_id: $app_id, confirm: $confirm) {
      number
      remote_app_id
      app_id
      app_name
    }
  }
`;

export const DETACH_TELEPHONY_NUMBER: TypedDocumentNode<{ detachTelephonyNumber: NumberRow[] }, { number: string; confirm: boolean }> = gql`
  mutation DetachTelephonyNumber($number: String!, $confirm: Boolean) {
    detachTelephonyNumber(number: $number, confirm: $confirm) {
      number
      remote_app_id
      app_id
      app_name
    }
  }
`;

/** One agent's CRM web or app, signed in (or not) to Vobiz calling, as it last reported. */
export type VoipAgentRow = Pick<CrmVoipAgent, 'user_id' | 'name' | 'email' | 'identity' | 'platform' | 'registered' | 'error' | 'last_seen_at'>;

export const CRM_VOIP_AGENTS: TypedDocumentNode<{ crmVoipAgents: VoipAgentRow[] }> = gql`
  query CrmVoipAgents {
    crmVoipAgents {
      user_id
      name
      email
      identity
      platform
      registered
      error
      last_seen_at
    }
  }
`;
