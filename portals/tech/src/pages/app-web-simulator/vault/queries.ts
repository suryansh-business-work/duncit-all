import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCreateSimulatorAccountArgs,
  MutationRevokeSimulatorAccountArgs,
  MutationRotateSimulatorAccountArgs,
  MutationSetSimulatorAccountAccessArgs,
  MutationTestSimulatorAccountArgs,
  MutationUpdateSimulatorAccountArgs,
  QuerySimulatorAccountsTableArgs,
  QuerySimulatorApplicationsArgs,
  SimulatorAccount,
  SimulatorAccountPage,
  SimulatorApplication,
  SimulatorVaultKeyStatus,
} from '@duncit/gql-types';

/** Everything that is ever shown about an account. What signs it in is not among it. */
export type AccountRow = Omit<SimulatorAccount, '__typename'>;

type AccountPage = Pick<SimulatorAccountPage, 'total'> & { rows: AccountRow[] };

const ACCOUNT_FIELDS = gql`
  fragment TechSimulatorAdminAccountFields on SimulatorAccount {
    id
    label
    application_key
    environment
    role_label
    expected_roles
    auth_type
    identifier_hint
    owner_id
    owner_name
    authorized_user_ids
    authorized_roles
    allowed_operations
    ai_allowed
    status
    expired
    expires_at
    rotated_at
    rotate_every_days
    rotation_status
    last_used_at
    last_success_at
    last_failure_at
    last_failure_code
    failures_in_a_row
    revoked_at
    revoke_reason
    notes
    updated_at
  }
`;

export const ACCOUNTS_TABLE: TypedDocumentNode<{ simulatorAccountsTable: AccountPage }, QuerySimulatorAccountsTableArgs> = gql`
  query TechSimulatorAdminAccountsTable($query: TableQueryInput) {
    simulatorAccountsTable(query: $query) {
      rows {
        ...TechSimulatorAdminAccountFields
      }
      total
    }
  }
  ${ACCOUNT_FIELDS}
`;

export type VaultStatus = Omit<SimulatorVaultKeyStatus, '__typename'>;

export const VAULT_STATUS: TypedDocumentNode<{ simulatorVaultStatus: VaultStatus }> = gql`
  query TechSimulatorAdminVaultStatus {
    simulatorVaultStatus {
      key_id
      dedicated
      accounts
      waiting
    }
  }
`;

export const RESEAL_VAULT: TypedDocumentNode<{ resealSimulatorVault: VaultStatus }> = gql`
  mutation TechSimulatorAdminResealVault {
    resealSimulatorVault {
      key_id
      dedicated
      accounts
      waiting
    }
  }
`;

export type VaultApplication = Pick<SimulatorApplication, 'id' | 'key' | 'name' | 'environment' | 'auth_types'>;

/** The applications an account can belong to. */
export const VAULT_APPLICATIONS: TypedDocumentNode<{ simulatorApplications: VaultApplication[] }, QuerySimulatorApplicationsArgs> = gql`
  query TechSimulatorAdminVaultApplications {
    simulatorApplications {
      id
      key
      name
      environment
      auth_types
    }
  }
`;

export const CREATE_ACCOUNT: TypedDocumentNode<{ createSimulatorAccount: AccountRow }, MutationCreateSimulatorAccountArgs> = gql`
  mutation TechSimulatorAdminCreateAccount($input: SimulatorAccountInput!) {
    createSimulatorAccount(input: $input) {
      ...TechSimulatorAdminAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;

export const UPDATE_ACCOUNT: TypedDocumentNode<{ updateSimulatorAccount: AccountRow }, MutationUpdateSimulatorAccountArgs> = gql`
  mutation TechSimulatorAdminUpdateAccount($id: ID!, $input: SimulatorAccountMetadataInput!) {
    updateSimulatorAccount(id: $id, input: $input) {
      ...TechSimulatorAdminAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;

export const SET_ACCOUNT_ACCESS: TypedDocumentNode<{ setSimulatorAccountAccess: AccountRow }, MutationSetSimulatorAccountAccessArgs> = gql`
  mutation TechSimulatorAdminSetAccountAccess($id: ID!, $input: SimulatorAccountAccessInput!) {
    setSimulatorAccountAccess(id: $id, input: $input) {
      ...TechSimulatorAdminAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;

export const ROTATE_ACCOUNT: TypedDocumentNode<{ rotateSimulatorAccount: AccountRow }, MutationRotateSimulatorAccountArgs> = gql`
  mutation TechSimulatorAdminRotateAccount($id: ID!, $input: SimulatorAccountRotateInput!) {
    rotateSimulatorAccount(id: $id, input: $input) {
      ...TechSimulatorAdminAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;

export const REVOKE_ACCOUNT: TypedDocumentNode<{ revokeSimulatorAccount: AccountRow }, MutationRevokeSimulatorAccountArgs> = gql`
  mutation TechSimulatorAdminRevokeAccount($id: ID!, $input: SimulatorAccountRevokeInput!) {
    revokeSimulatorAccount(id: $id, input: $input) {
      ...TechSimulatorAdminAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;

export const TEST_ACCOUNT: TypedDocumentNode<{ testSimulatorAccount: AccountRow }, MutationTestSimulatorAccountArgs> = gql`
  mutation TechSimulatorAdminTestAccount($id: ID!) {
    testSimulatorAccount(id: $id) {
      ...TechSimulatorAdminAccountFields
    }
  }
  ${ACCOUNT_FIELDS}
`;
