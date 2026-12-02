/**
 * App Web Simulator's account vault: the reads an AI may make (which accounts
 * exist, never what signs them in) and the writes only a person makes in the
 * console. Two modules, so the writes can be kept out of MCP as a whole.
 */
export const simulatorAccountTypeDefs = /* GraphQL */ `
  "A saved demo or test account. What signs it in is never part of any answer."
  type SimulatorAccount {
    id: ID!
    label: String!
    "One application's key, or ALL: every application of the account's environment."
    application_key: String!
    environment: SimulatorEnvironment!
    "What the account is for, as an older console described it; empty on newer accounts."
    role_label: String!
    "The roles an older account requires the application to report after sign-in; empty means whatever the application reports."
    expected_roles: [String!]!
    auth_type: SimulatorAuthType!
    "The identifier with its middle hidden."
    identifier_hint: String!
    owner_id: ID!
    owner_name: String!
    authorized_user_ids: [ID!]!
    authorized_roles: [String!]!
    "MANUAL, AUTOMATION, RECORDING."
    allowed_operations: [String!]!
    ai_allowed: Boolean!
    "ACTIVE or REVOKED."
    status: String!
    expired: Boolean!
    expires_at: String
    rotated_at: String!
    rotate_every_days: Int!
    "NONE, FRESH, DUE_SOON or OVERDUE."
    rotation_status: String!
    last_used_at: String
    last_success_at: String
    last_failure_at: String
    last_failure_code: String!
    failures_in_a_row: Int!
    revoked_at: String
    revoke_reason: String!
    notes: String!
    updated_at: String!
  }

  type SimulatorAccountPage {
    rows: [SimulatorAccount!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "Where a person saves an account that is not in the vault yet. Hand the url to the user; never ask for, take or send a password yourself."
  type SimulatorAddAccountLink {
    "The Tech portal's Add account form, with the application and environment already chosen."
    url: String!
    "One application's key, or ALL."
    application_key: String!
    environment: SimulatorEnvironment!
    "What the person does there, in order."
    steps: [String!]!
  }

  extend type Query {
    "A link that lets a person save the sign-in details of an account for this application, in the Tech portal. Use it when simulator_accounts has none that fits; afterwards sign in by the new account's id."
    simulatorAddAccountLink(application_key: String!, environment: SimulatorEnvironment!): SimulatorAddAccountLink!
    "The accounts you may sign in with, for one application in one environment."
    simulatorAccounts(application_key: String!, environment: SimulatorEnvironment!): [SimulatorAccount!]!
    "One account's metadata."
    simulatorAccount(id: ID!): SimulatorAccount!
    "Server-side table page over the accounts you may see."
    simulatorAccountsTable(query: TableQueryInput): SimulatorAccountPage!
  }
`;

export const simulatorVaultTypeDefs = /* GraphQL */ `
  type SimulatorVaultKeyStatus {
    key_id: String!
    "True when the vault has a key of its own rather than one derived from the server's."
    dedicated: Boolean!
    accounts: Int!
    "Accounts still sealed with an older key."
    waiting: Int!
  }

  input SimulatorAccountInput {
    label: String!
    "One application's key, or ALL: every application of the account's environment."
    application_key: String!
    environment: SimulatorEnvironment!
    role_label: String @deprecated(reason: "No longer asked: roles are read from the application after sign-in. An update without it keeps the stored value.")
    expected_roles: [String!] @deprecated(reason: "No longer asked: roles are read from the application after sign-in. An update without it keeps the stored value.")
    auth_type: SimulatorAuthType!
    phone_extension: String
    allowed_operations: [String!]!
    ai_allowed: Boolean
    expires_at: String
    rotate_every_days: Int
    notes: String
    "The email address, or the phone number's digits."
    identifier: String
    password: String
  }

  input SimulatorAccountMetadataInput {
    label: String!
    "One application's key, or ALL: every application of the account's environment."
    application_key: String!
    environment: SimulatorEnvironment!
    role_label: String @deprecated(reason: "No longer asked: roles are read from the application after sign-in. An update without it keeps the stored value.")
    expected_roles: [String!] @deprecated(reason: "No longer asked: roles are read from the application after sign-in. An update without it keeps the stored value.")
    auth_type: SimulatorAuthType!
    phone_extension: String
    allowed_operations: [String!]!
    ai_allowed: Boolean
    expires_at: String
    rotate_every_days: Int
    notes: String
  }

  input SimulatorAccountAccessInput {
    owner_id: ID!
    authorized_user_ids: [ID!]!
    authorized_roles: [String!]!
  }

  input SimulatorAccountRotateInput {
    identifier: String
    password: String
  }

  input SimulatorAccountRevokeInput {
    reason: String!
  }

  extend type Query {
    simulatorVaultStatus: SimulatorVaultKeyStatus!
  }

  extend type Mutation {
    createSimulatorAccount(input: SimulatorAccountInput!): SimulatorAccount!
    updateSimulatorAccount(id: ID!, input: SimulatorAccountMetadataInput!): SimulatorAccount!
    "Who owns and may use it. Open sessions of anybody who no longer may are closed."
    setSimulatorAccountAccess(id: ID!, input: SimulatorAccountAccessInput!): SimulatorAccount!
    rotateSimulatorAccount(id: ID!, input: SimulatorAccountRotateInput!): SimulatorAccount!
    "Ends the account's use at once and closes every session signed in with it."
    revokeSimulatorAccount(id: ID!, input: SimulatorAccountRevokeInput!): SimulatorAccount!
    "Opens a browser, signs in, and closes it again."
    testSimulatorAccount(id: ID!): SimulatorAccount!
    "Re-seals every account with the newest key."
    resealSimulatorVault: SimulatorVaultKeyStatus!
  }
`;
