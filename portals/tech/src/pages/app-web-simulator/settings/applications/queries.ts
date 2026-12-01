import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCheckSimulatorApplicationArgs,
  MutationCreateSimulatorApplicationArgs,
  MutationSetSimulatorApplicationEnabledArgs,
  MutationUpdateSimulatorApplicationArgs,
  QuerySimulatorApplicationsTableArgs,
  SimulatorApplication,
  SimulatorApplicationPage,
} from '@duncit/gql-types';

export type ApplicationRow = Omit<SimulatorApplication, '__typename'>;

type ApplicationPage = Pick<SimulatorApplicationPage, 'total'> & { rows: ApplicationRow[] };

export const APPLICATIONS_TABLE: TypedDocumentNode<{ simulatorApplicationsTable: ApplicationPage }, QuerySimulatorApplicationsTableArgs> = gql`
  query TechSimulatorAdminApplicationsTable($query: TableQueryInput) {
    simulatorApplicationsTable(query: $query) {
      rows {
        id
        key
        name
        kind
        environment
        base_url
        login_path
        storage_key
        graphql_url
        auth_types
        allowed_roles
        navigation_hosts
        resource_hosts
        privacy_selectors
        device_categories
        recording_allowed
        ai_allowed
        enabled
        notes
        health_status
        health_code
        health_ms
        health_checked_at
        updated_at
      }
      total
    }
  }
`;

type Saved = Pick<SimulatorApplication, 'id'>;

export const CREATE_APPLICATION: TypedDocumentNode<{ createSimulatorApplication: Saved }, MutationCreateSimulatorApplicationArgs> = gql`
  mutation TechSimulatorAdminCreateApplication($input: SimulatorApplicationInput!) {
    createSimulatorApplication(input: $input) {
      id
    }
  }
`;

export const UPDATE_APPLICATION: TypedDocumentNode<{ updateSimulatorApplication: Saved }, MutationUpdateSimulatorApplicationArgs> = gql`
  mutation TechSimulatorAdminUpdateApplication($id: ID!, $input: SimulatorApplicationInput!) {
    updateSimulatorApplication(id: $id, input: $input) {
      id
    }
  }
`;

export const SET_APPLICATION_ENABLED: TypedDocumentNode<{ setSimulatorApplicationEnabled: Saved }, MutationSetSimulatorApplicationEnabledArgs> = gql`
  mutation TechSimulatorAdminSetApplicationEnabled($id: ID!, $enabled: Boolean!) {
    setSimulatorApplicationEnabled(id: $id, enabled: $enabled) {
      id
    }
  }
`;

export const CHECK_APPLICATION: TypedDocumentNode<
  { checkSimulatorApplication: Pick<SimulatorApplication, 'id' | 'health_status' | 'health_code' | 'health_ms'> },
  MutationCheckSimulatorApplicationArgs
> = gql`
  mutation TechSimulatorAdminCheckApplication($id: ID!) {
    checkSimulatorApplication(id: $id) {
      id
      health_status
      health_code
      health_ms
    }
  }
`;
