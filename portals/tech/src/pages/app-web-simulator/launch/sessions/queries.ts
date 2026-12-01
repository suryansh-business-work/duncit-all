import { gql, type TypedDocumentNode } from '@apollo/client';
import type { MutationCloseSimulatorSessionArgs, QuerySimulatorSessionsTableArgs, SimulatorSession } from '@duncit/gql-types';

export type SessionRow = Pick<
  SimulatorSession,
  'id' | 'owner_name' | 'application_name' | 'environment' | 'device_name' | 'mode' | 'status' | 'live' | 'account_label' | 'auth_status' | 'created_at' | 'ended_at'
>;

const SESSION_ROW_FIELDS = `
  id
  owner_name
  application_name
  environment
  device_name
  mode
  status
  live
  account_label
  auth_status
  created_at
  ended_at
`;

export const SIMULATOR_LIVE_SESSIONS: TypedDocumentNode<{ simulatorLiveSessions: SessionRow[] }> = gql`
  query TechSimulatorLiveSessions {
    simulatorLiveSessions { ${SESSION_ROW_FIELDS} }
  }
`;

export const SIMULATOR_SESSIONS_TABLE: TypedDocumentNode<
  { simulatorSessionsTable: { rows: SessionRow[]; total: number } },
  QuerySimulatorSessionsTableArgs
> = gql`
  query TechSimulatorSessionsTable($query: TableQueryInput) {
    simulatorSessionsTable(query: $query) {
      rows { ${SESSION_ROW_FIELDS} }
      total
    }
  }
`;

export const CLOSE_SIMULATOR_SESSION: TypedDocumentNode<
  { closeSimulatorSession: Pick<SimulatorSession, 'id' | 'status' | 'live' | 'ended_at' | 'close_reason'> },
  MutationCloseSimulatorSessionArgs
> = gql`
  mutation TechSimulatorCloseSession($session_id: ID!) {
    closeSimulatorSession(session_id: $session_id) {
      id
      status
      live
      ended_at
      close_reason
    }
  }
`;

/** Whether the simulator is stopped for everyone. */
export const SIMULATOR_EMERGENCY: TypedDocumentNode<{ simulatorSettings: { emergency_stop: boolean } }> = gql`
  query TechSimulatorEmergency {
    simulatorSettings {
      emergency_stop
    }
  }
`;
