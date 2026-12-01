import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCancelSimulatorExecutionArgs,
  MutationExecuteSimulatorScenarioArgs,
  QuerySimulatorExecutionArgs,
  QuerySimulatorExecutionsTableArgs,
  SimulatorRunStep,
  SimulatorScenarioRun,
} from '@duncit/gql-types';

export const EXECUTE_SCENARIO: TypedDocumentNode<
  { executeSimulatorScenario: Pick<SimulatorScenarioRun, 'id'> },
  MutationExecuteSimulatorScenarioArgs
> = gql`
  mutation TechSimulatorExecuteScenario($input: SimulatorExecuteInput!) {
    executeSimulatorScenario(input: $input) {
      id
    }
  }
`;

export const CANCEL_EXECUTION: TypedDocumentNode<
  { cancelSimulatorExecution: Pick<SimulatorScenarioRun, 'id' | 'status'> },
  MutationCancelSimulatorExecutionArgs
> = gql`
  mutation TechSimulatorCancelExecution($id: ID!) {
    cancelSimulatorExecution(id: $id) {
      id
      status
    }
  }
`;

export type RunRow = Pick<
  SimulatorScenarioRun,
  'id' | 'scenario_name' | 'version' | 'started_by' | 'status' | 'total_steps' | 'done_steps' | 'error_code' | 'started_at' | 'finished_at'
>;

export const EXECUTIONS_TABLE: TypedDocumentNode<
  { simulatorExecutionsTable: { rows: RunRow[]; total: number } },
  QuerySimulatorExecutionsTableArgs
> = gql`
  query TechSimulatorExecutionsTable($query: TableQueryInput) {
    simulatorExecutionsTable(query: $query) {
      rows {
        id
        scenario_name
        version
        started_by
        status
        total_steps
        done_steps
        error_code
        started_at
        finished_at
      }
      total
    }
  }
`;

export type RunStepRow = Pick<SimulatorRunStep, 'index' | 'action' | 'ok' | 'duration_ms' | 'code' | 'message' | 'attempts' | 'note'>;

export type RunDetail = RunRow &
  Pick<SimulatorScenarioRun, 'scenario_id' | 'session_id' | 'recording_id' | 'failed_step' | 'error_message'> & { steps: RunStepRow[] };

export const EXECUTION: TypedDocumentNode<{ simulatorExecution: RunDetail }, QuerySimulatorExecutionArgs> = gql`
  query TechSimulatorExecution($id: ID!) {
    simulatorExecution(id: $id) {
      id
      scenario_id
      scenario_name
      version
      session_id
      recording_id
      started_by
      status
      total_steps
      done_steps
      steps {
        index
        action
        ok
        duration_ms
        code
        message
        attempts
        note
      }
      failed_step
      error_code
      error_message
      started_at
      finished_at
    }
  }
`;
