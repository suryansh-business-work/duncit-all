import gql from 'graphql-tag';

/**
 * Tech › Environment › Vobiz › Applications and Numbers. Tech managers only.
 * Reads never change Vobiz; a push or a number change runs only with
 * confirm: true. Vobiz applications and numbers are never deleted here.
 */
export const telephonyAppTypeDefs = gql`
  "One webhook of an application: the server route it uses and the URL Vobiz is given."
  type TelephonyHook {
    "The route on this server, from the purpose registry. Null for a custom application."
    path: String
    method: String!
    "A URL typed by hand that replaces the computed one. Empty when the computed URL is used."
    override_url: String!
    "The URL Vobiz is given: the override, else this server's base URL plus the path."
    url: String!
  }

  "A field where Duncit's application and the Vobiz copy differ."
  type TelephonyFieldChange {
    field: String!
    local: String!
    remote: String!
  }

  "What an application is for, from the purpose registry."
  type TelephonyPurposeDef {
    purpose: String!
    label: String!
    description: String!
    inbound: String!
    streams: Boolean!
  }

  "One Vobiz voice application as this environment manages it."
  type TelephonyApp {
    "Null for a purpose shown with its defaults but not saved yet."
    id: ID
    purpose: String!
    label: String!
    description: String!
    streams: Boolean!
    name: String!
    "The application's id on Vobiz. Null until it is pushed or imported."
    remote_app_id: String
    answer: TelephonyHook!
    hangup: TelephonyHook!
    fallback: TelephonyHook!
    public_uri: Boolean!
    default_endpoint_app: Boolean!
    attached_numbers: [String!]!
    recording_enabled: Boolean!
    stream_enabled: Boolean!
    ai_prompt_id: String!
    "never_synced, in_sync, drift or error."
    sync_status: String!
    "ISO time."
    last_synced_at: String
    last_synced_by: String
    sync_message: String!
    "How the saved application differs from the Vobiz copy last read (every field before the first push)."
    changes: [TelephonyFieldChange!]!
  }

  type TelephonyApps {
    "production, staging or local, read from this server's own base URL."
    env: String!
    base_url: String!
    purposes: [TelephonyPurposeDef!]!
    apps: [TelephonyApp!]!
  }

  type TelephonyImportResult {
    "How many applications Vobiz listed."
    imported: Int!
    "How many of them were new rows."
    created: Int!
    env: String!
    base_url: String!
    purposes: [TelephonyPurposeDef!]!
    apps: [TelephonyApp!]!
  }

  "What a push would change on Vobiz, read live."
  type TelephonyPushPreview {
    env: String!
    "True when the push creates the application on Vobiz."
    creates: Boolean!
    "Why the push would be refused (a wrong host, a missing URL), or null."
    problem: String
    production_warning: Boolean!
    changes: [TelephonyFieldChange!]!
  }

  type TelephonyNumber {
    number: String!
    "The Vobiz application the number answers with, or null."
    remote_app_id: String
    "The Duncit row of that application, when it is one of ours."
    app_id: ID
    app_name: String
  }

  type TelephonyProbeCheck {
    "answer, hangup, fallback or stream."
    name: String!
    url: String!
    ok: Boolean!
    status: Int
    message: String!
  }

  type TelephonyProbeResult {
    ok: Boolean!
    checks: [TelephonyProbeCheck!]!
  }

  input TelephonyAppInput {
    "The application to edit. Omit to add one."
    id: ID
    "crm_calls, ai_calls, inbound_support or custom."
    purpose: String!
    "Letters, digits, - and _ only, at most 64."
    name: String!
    "Replaces the computed Answer URL. Needed for custom; leave empty to use the computed one."
    answer_override: String
    hangup_override: String
    fallback_override: String
    "POST (default) or GET, for all three webhooks."
    method: String
    public_uri: Boolean
    default_endpoint_app: Boolean
    recording_enabled: Boolean
    "ai_calls only: answer with the real-time audio stream."
    stream_enabled: Boolean
    "ai_calls only: the AI Call Prompt incoming callers hear."
    ai_prompt_id: String
  }

  extend type Query {
    "This environment's Vobiz applications with every URL to paste into Vobiz and their sync state. Reads nothing from Vobiz."
    telephonyApps: TelephonyApps!
    "What pushing one application would change on Vobiz, read live from Vobiz. Changes nothing."
    previewTelephonyApp(id: ID!): TelephonyPushPreview!
    "Every number on the Vobiz account and the application it answers with, read live."
    telephonyNumbers: [TelephonyNumber!]!
    "Checks that each URL of an application is reachable and refuses unsigned callers (and the AI stream for AI apps). No call is placed or logged."
    testTelephonyApp(id: ID!): TelephonyProbeResult!
    "Every agent's in-app calling client (CRM web or app) and whether it is signed in to Vobiz."
    crmVoipAgents: [CrmVoipAgent!]!
  }

  extend type Mutation {
    "Adds or edits an application in Duncit only; Vobiz is not changed until it is pushed."
    saveTelephonyApp(input: TelephonyAppInput!): TelephonyApp!
    "Reads every application from Vobiz into this list: known ones get a fresh snapshot, new ones become rows. Vobiz is not changed."
    importTelephonyApps: TelephonyImportResult!
    "Reads each pushed application back from Vobiz and marks it in sync, drifted or unreadable. Vobiz is not changed."
    checkTelephonyApps: TelephonyApps!
    "Creates or updates the application on Vobiz. Needs confirm: true; on production it changes the live carrier."
    pushTelephonyApp(id: ID!, confirm: Boolean): TelephonyApp!
    "Points a Vobiz number at a pushed application. Needs confirm: true: calls to that number are answered by it from then on."
    attachTelephonyNumber(number: String!, app_id: ID!, confirm: Boolean): [TelephonyNumber!]!
    "Takes a number off its application (the number stays on the account). Needs confirm: true."
    detachTelephonyNumber(number: String!, confirm: Boolean): [TelephonyNumber!]!
  }
`;
