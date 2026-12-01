import { gql, type TypedDocumentNode } from '@apollo/client';
import type { QuerySimulatorLogsTableArgs, QuerySimulatorOverviewArgs, SimulatorEvent, SimulatorOverview } from '@duncit/gql-types';

export type OverviewFigures = Omit<SimulatorOverview, '__typename' | 'days'>;

export type Worker = OverviewFigures['workers'][number];

export type RecentEvent = Pick<SimulatorEvent, 'id' | 'at' | 'category' | 'type' | 'result' | 'actor_name' | 'actor_kind' | 'application_key' | 'environment' | 'message'>;

export const SIMULATOR_OVERVIEW: TypedDocumentNode<{ simulatorOverview: OverviewFigures }, QuerySimulatorOverviewArgs> = gql`
  query TechSimulatorOverview($days: Int, $environment: SimulatorEnvironment, $application_key: String) {
    simulatorOverview(days: $days, environment: $environment, application_key: $application_key) {
      active_sessions
      devices
      applications
      accounts
      recordings_today
      sign_ins_ok
      sign_ins_failed
      automation_runs
      automation_success_rate
      video_projects
      renders_pending
      renders_completed
      renders_failed
      tutorials_published
      storage_bytes
      workers {
        kind
        configured
        connected
        version
        cpu_percent
        memory_mb
        memory_limit_mb
        disk_free_mb
        active
        capacity
      }
      warnings {
        code
        count
      }
    }
  }
`;

export const SIMULATOR_RECENT_ACTIVITY: TypedDocumentNode<{ simulatorLogsTable: { rows: RecentEvent[] } }, QuerySimulatorLogsTableArgs> = gql`
  query TechSimulatorRecentActivity($query: TableQueryInput) {
    simulatorLogsTable(query: $query) {
      rows {
        id
        at
        category
        type
        result
        actor_name
        actor_kind
        application_key
        environment
        message
      }
    }
  }
`;
