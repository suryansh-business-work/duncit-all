import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  QuerySimulatorLogsCsvArgs,
  QuerySimulatorLogsTableArgs,
  QuerySimulatorSessionTimelineArgs,
  SimulatorChainReport,
  SimulatorEvent,
  SimulatorEventPage,
} from '@duncit/gql-types';

export type LogEvent = Omit<SimulatorEvent, '__typename'>;

type EventPage = Pick<SimulatorEventPage, 'total'> & { rows: LogEvent[] };

export const LOGS_TABLE: TypedDocumentNode<{ simulatorLogsTable: EventPage }, QuerySimulatorLogsTableArgs> = gql`
  query TechSimulatorAdminLogsTable($category: SimulatorLogCategory, $query: TableQueryInput) {
    simulatorLogsTable(category: $category, query: $query) {
      rows {
        id
        at
        category
        type
        result
        correlation_id
        actor_id
        actor_name
        actor_kind
        application_key
        environment
        device_name
        account_id
        session_id
        recording_id
        project_id
        operation
        duration_ms
        error_code
        message
        data_json
        chain_seq
      }
      total
    }
  }
`;

export type TimelineEvent = Pick<SimulatorEvent, 'id' | 'at' | 'category' | 'type' | 'result' | 'message' | 'duration_ms'>;

export const SESSION_TIMELINE: TypedDocumentNode<{ simulatorSessionTimeline: TimelineEvent[] }, QuerySimulatorSessionTimelineArgs> = gql`
  query TechSimulatorAdminTimeline($session_id: ID!) {
    simulatorSessionTimeline(session_id: $session_id) {
      id
      at
      category
      type
      result
      message
      duration_ms
    }
  }
`;

export const LOGS_CSV: TypedDocumentNode<{ simulatorLogsCsv: string }, QuerySimulatorLogsCsvArgs> = gql`
  query TechSimulatorAdminLogsCsv($category: SimulatorLogCategory) {
    simulatorLogsCsv(category: $category)
  }
`;

export type ChainReport = Omit<SimulatorChainReport, '__typename'>;

export const VERIFY_LOGS: TypedDocumentNode<{ verifySimulatorLogs: ChainReport }> = gql`
  mutation TechSimulatorAdminVerifyLogs {
    verifySimulatorLogs {
      ok
      checked
      first_seq
      last_seq
      broken_at
    }
  }
`;
