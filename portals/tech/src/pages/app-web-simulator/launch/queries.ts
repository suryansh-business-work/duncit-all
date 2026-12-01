import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCreateSimulatorSessionArgs,
  QuerySimulatorAccountsArgs,
  SimulatorAccount,
  SimulatorApplication,
  SimulatorDevice,
  SimulatorSession,
} from '@duncit/gql-types';

export type LaunchApplication = Pick<SimulatorApplication, 'id' | 'key' | 'name' | 'environment' | 'auth_types' | 'device_categories' | 'ai_allowed'>;

export type LaunchDevice = Pick<SimulatorDevice, 'id' | 'name' | 'category' | 'width' | 'height'>;

export type LaunchAccount = Pick<SimulatorAccount, 'id' | 'label' | 'role_label' | 'identifier_hint' | 'allowed_operations' | 'status' | 'expired'>;

/** The applications this person may open, in every environment. */
export const SIMULATOR_APPLICATIONS: TypedDocumentNode<{ simulatorApplications: LaunchApplication[] }> = gql`
  query TechSimulatorApplications {
    simulatorApplications {
      id
      key
      name
      environment
      auth_types
      device_categories
      ai_allowed
    }
  }
`;

export const SIMULATOR_DEVICES: TypedDocumentNode<{ simulatorDevices: LaunchDevice[] }> = gql`
  query TechSimulatorLaunchDevices {
    simulatorDevices {
      id
      name
      category
      width
      height
    }
  }
`;

/** The accounts this person may sign in with, for one application in one environment. */
export const SIMULATOR_LAUNCH_ACCOUNTS: TypedDocumentNode<{ simulatorAccounts: LaunchAccount[] }, QuerySimulatorAccountsArgs> = gql`
  query TechSimulatorLaunchAccounts($application_key: String!, $environment: SimulatorEnvironment!) {
    simulatorAccounts(application_key: $application_key, environment: $environment) {
      id
      label
      role_label
      identifier_hint
      allowed_operations
      status
      expired
    }
  }
`;

export const CREATE_SIMULATOR_SESSION: TypedDocumentNode<{ createSimulatorSession: Pick<SimulatorSession, 'id'> }, MutationCreateSimulatorSessionArgs> = gql`
  mutation TechSimulatorCreateSession($input: SimulatorSessionInput!) {
    createSimulatorSession(input: $input) {
      id
    }
  }
`;
