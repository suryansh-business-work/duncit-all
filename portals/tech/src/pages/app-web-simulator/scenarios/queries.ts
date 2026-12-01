import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCreateSimulatorScenarioArgs,
  MutationDuplicateSimulatorScenarioArgs,
  MutationRestoreSimulatorScenarioArgs,
  MutationSetSimulatorScenarioArchivedArgs,
  MutationUpdateSimulatorScenarioArgs,
  QuerySimulatorAccountsArgs,
  QuerySimulatorScenarioArgs,
  QuerySimulatorScenarioDraftArgs,
  QuerySimulatorScenariosTableArgs,
  QuerySimulatorScenarioVersionsArgs,
  QuerySimulatorSessionsTableArgs,
  QueryValidateSimulatorScenarioArgs,
  SimulatorAccount,
  SimulatorApplication,
  SimulatorDevice,
  SimulatorScenario,
  SimulatorScenarioCheck,
  SimulatorScenarioDraft,
  SimulatorScenarioVersion,
  SimulatorSession,
} from '@duncit/gql-types';

export type ScenarioRow = Pick<
  SimulatorScenario,
  | 'id'
  | 'name'
  | 'status'
  | 'application_key'
  | 'environment'
  | 'role_label'
  | 'device_id'
  | 'account_id'
  | 'record'
  | 'shared'
  | 'version'
  | 'owner_id'
  | 'owner_name'
  | 'runs'
  | 'passes'
  | 'last_run_at'
  | 'last_run_status'
  | 'updated_at'
  | 'variables'
>;

export const SCENARIOS_TABLE: TypedDocumentNode<
  { simulatorScenariosTable: { rows: ScenarioRow[]; total: number } },
  QuerySimulatorScenariosTableArgs
> = gql`
  query TechSimulatorScenariosTable($query: TableQueryInput) {
    simulatorScenariosTable(query: $query) {
      rows {
        id
        name
        status
        application_key
        environment
        role_label
        device_id
        account_id
        record
        shared
        version
        owner_id
        owner_name
        runs
        passes
        last_run_at
        last_run_status
        updated_at
        variables {
          key
          value
          label
        }
      }
      total
    }
  }
`;

export type ScenarioDetail = Omit<SimulatorScenario, 'runs' | 'passes' | 'last_run_at' | 'last_run_status' | 'updated_at'>;

export const SCENARIO: TypedDocumentNode<{ simulatorScenario: ScenarioDetail }, QuerySimulatorScenarioArgs> = gql`
  query TechSimulatorScenario($id: ID!) {
    simulatorScenario(id: $id) {
      id
      name
      description
      status
      application_key
      environment
      role_label
      device_id
      account_id
      preconditions
      expected_result
      narration
      steps {
        action
        target {
          ref
          role
          name
          label
          test_id
          text
          placeholder
          css
          exact
          nth
        }
        url
        value
        key
        direction
        dx
        dy
        distance
        ms
        state
        checked
        index
        media_id
        timeout_ms
        note
        chapter
        narration
        optional
      }
      variables {
        key
        value
        label
      }
      record
      preset
      aspect
      fps
      max_seconds
      retries
      shared
      version
      owner_id
      owner_name
    }
  }
`;

export type DraftData = Pick<SimulatorScenarioDraft, 'steps' | 'variables' | 'skipped'>;

export const SCENARIO_DRAFT: TypedDocumentNode<{ simulatorScenarioDraft: DraftData }, QuerySimulatorScenarioDraftArgs> = gql`
  query TechSimulatorScenarioDraft($session_id: ID!) {
    simulatorScenarioDraft(session_id: $session_id) {
      steps {
        action
        target {
          role
          name
          test_id
          text
          placeholder
        }
        value
      }
      variables {
        key
        value
        label
      }
      skipped
    }
  }
`;

export type SessionChoice = Pick<
  SimulatorSession,
  'id' | 'application_key' | 'application_name' | 'environment' | 'device_id' | 'device_name' | 'created_at'
>;

export const DRAFT_SESSIONS: TypedDocumentNode<
  { simulatorSessionsTable: { rows: SessionChoice[] } },
  QuerySimulatorSessionsTableArgs
> = gql`
  query TechSimulatorDraftSessions($query: TableQueryInput) {
    simulatorSessionsTable(query: $query) {
      rows {
        id
        application_key
        application_name
        environment
        device_id
        device_name
        created_at
      }
    }
  }
`;

/** The session a scenario is started from: what the new scenario takes from it. */
export const DRAFT_SESSION: TypedDocumentNode<{ simulatorSession: SessionChoice }, { id: string }> = gql`
  query TechSimulatorDraftSession($id: ID!) {
    simulatorSession(id: $id) {
      id
      application_key
      application_name
      environment
      device_id
      device_name
      created_at
    }
  }
`;

export type VersionRow = Pick<SimulatorScenarioVersion, 'version' | 'steps' | 'saved_by_name' | 'created_at'>;

export const SCENARIO_VERSIONS: TypedDocumentNode<
  { simulatorScenarioVersions: VersionRow[] },
  QuerySimulatorScenarioVersionsArgs
> = gql`
  query TechSimulatorScenarioVersions($id: ID!) {
    simulatorScenarioVersions(id: $id) {
      version
      steps
      saved_by_name
      created_at
    }
  }
`;

export type CheckData = Pick<SimulatorScenarioCheck, 'ok' | 'issues'>;

export const CHECK_SCENARIO: TypedDocumentNode<
  { validateSimulatorScenario: CheckData },
  QueryValidateSimulatorScenarioArgs
> = gql`
  query TechSimulatorCheckScenario($input: SimulatorScenarioInput!) {
    validateSimulatorScenario(input: $input) {
      ok
      issues {
        step
        level
        code
      }
    }
  }
`;

type SavedScenario = Pick<SimulatorScenario, 'id' | 'version'>;

export const CREATE_SCENARIO: TypedDocumentNode<
  { createSimulatorScenario: SavedScenario },
  MutationCreateSimulatorScenarioArgs
> = gql`
  mutation TechSimulatorCreateScenario($input: SimulatorScenarioInput!) {
    createSimulatorScenario(input: $input) {
      id
      version
    }
  }
`;

export const UPDATE_SCENARIO: TypedDocumentNode<
  { updateSimulatorScenario: SavedScenario },
  MutationUpdateSimulatorScenarioArgs
> = gql`
  mutation TechSimulatorUpdateScenario($id: ID!, $input: SimulatorScenarioInput!) {
    updateSimulatorScenario(id: $id, input: $input) {
      id
      version
    }
  }
`;

export const DUPLICATE_SCENARIO: TypedDocumentNode<
  { duplicateSimulatorScenario: SavedScenario },
  MutationDuplicateSimulatorScenarioArgs
> = gql`
  mutation TechSimulatorDuplicateScenario($id: ID!) {
    duplicateSimulatorScenario(id: $id) {
      id
      version
    }
  }
`;

export const ARCHIVE_SCENARIO: TypedDocumentNode<
  { setSimulatorScenarioArchived: Pick<SimulatorScenario, 'id' | 'status'> },
  MutationSetSimulatorScenarioArchivedArgs
> = gql`
  mutation TechSimulatorArchiveScenario($id: ID!, $archived: Boolean!) {
    setSimulatorScenarioArchived(id: $id, archived: $archived) {
      id
      status
    }
  }
`;

export const RESTORE_SCENARIO: TypedDocumentNode<
  { restoreSimulatorScenario: SavedScenario },
  MutationRestoreSimulatorScenarioArgs
> = gql`
  mutation TechSimulatorRestoreScenario($id: ID!, $version: Int!) {
    restoreSimulatorScenario(id: $id, version: $version) {
      id
      version
    }
  }
`;

export type DeviceChoice = Pick<SimulatorDevice, 'id' | 'name'>;
export type ApplicationChoice = Pick<SimulatorApplication, 'id' | 'key' | 'name' | 'environment'>;
export type AccountChoice = Pick<SimulatorAccount, 'id' | 'label' | 'role_label'>;

export const SCENARIO_CHOICES: TypedDocumentNode<
  { simulatorDevices: DeviceChoice[]; simulatorApplications: ApplicationChoice[] },
  Record<string, never>
> = gql`
  query TechSimulatorScenarioChoices {
    simulatorDevices {
      id
      name
    }
    simulatorApplications {
      id
      key
      name
      environment
    }
  }
`;

export const SCENARIO_ACCOUNTS: TypedDocumentNode<{ simulatorAccounts: AccountChoice[] }, QuerySimulatorAccountsArgs> = gql`
  query TechSimulatorScenarioAccounts($application_key: String!, $environment: SimulatorEnvironment!) {
    simulatorAccounts(application_key: $application_key, environment: $environment) {
      id
      label
      role_label
    }
  }
`;
