import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamRecording,
  ClickstreamSessionReplay,
  ClickstreamSimulatorScenario,
  ClickstreamSimulatorStatus,
  ClickstreamTestCase,
  QueryExportClickstreamSessionReportArgs,
  QueryGenerateClickstreamTestCaseArgs,
  QueryGetClickstreamRecordingArgs,
  QueryGetClickstreamSessionReplayArgs,
} from '@duncit/gql-types';

export type { ClickstreamRecordingRow, ClickstreamSessionReplay, ClickstreamTimelineEvent } from '@duncit/gql-types';

export const CLICKSTREAM_REPLAY: TypedDocumentNode<{ getClickstreamSessionReplay: ClickstreamSessionReplay }, QueryGetClickstreamSessionReplayArgs> = gql`
  query ClickstreamSessionReplay($session_id: String!, $reason: String!) {
    getClickstreamSessionReplay(session_id: $session_id, reason: $reason) {
      session { session_id user_id platform app_version device_type started_at ended_at duration_ms events errors frustrations has_replay has_recording }
      metadata { device_model browser os_version viewport network_type }
      truncated
      sequence_gaps
      gap_ranges { from to }
      events {
        id
        event_name
        category
        occurred_at
        screen_name
        component_id
        component_type
        label
        duration_ms
        x
        y
        action_status
        error_code
        marker
      }
      replay_kind
      fidelity
      completeness
      missing_chunks
      chunks { seq kind screen started_at ended_at event_count bytes url expires_at }
    }
  }
`;

export const CLICKSTREAM_RECORDINGS_PAGE = gql`
  query ClickstreamRecordingsPage($filter: ClickstreamFilterInput, $page: Int, $page_size: Int) {
    listClickstreamRecordings(filter: $filter, page: $page, page_size: $page_size) {
      total
      rows: recordings { id session_id user_id platform screen started_at ended_at frames bytes fps status stop_reason trigger }
    }
  }
`;

export const CLICKSTREAM_RECORDING: TypedDocumentNode<{ getClickstreamRecording: ClickstreamRecording }, QueryGetClickstreamRecordingArgs> = gql`
  query ClickstreamRecording($id: ID!, $reason: String!) {
    getClickstreamRecording(id: $id, reason: $reason) {
      id
      session_id
      platform
      screen
      fps
      width
      height
      started_at
      ended_at
      frames
      bytes
      status
      stop_reason
      files { seq frames bytes from_ms to_ms url expires_at }
    }
  }
`;

export const CLICKSTREAM_SIMULATOR_STATUS: TypedDocumentNode<{ getClickstreamSimulatorStatus: ClickstreamSimulatorStatus }> = gql`
  query ClickstreamSimulatorStatus {
    getClickstreamSimulatorStatus {
      reconstruction_enabled
      test_generation_enabled
      emergency_stop
      sessions_in_use
      max_sessions
      environment
    }
  }
`;

const SCENARIO_FIELDS = 'scenario_id link application_key steps accuracy gaps run_id';

type ScenarioResult<K extends string> = TypedDocumentNode<Record<K, ClickstreamSimulatorScenario>, { session_id: string }>;

export const REPLICATE_SESSION: ScenarioResult<'replicateClickstreamSession'> = gql`
  mutation ReplicateClickstreamSession($session_id: String!) {
    replicateClickstreamSession(session_id: $session_id) { ${SCENARIO_FIELDS} }
  }
`;

export const REPRODUCE_ERROR: ScenarioResult<'reproduceClickstreamError'> = gql`
  mutation ReproduceClickstreamError($session_id: String!) {
    reproduceClickstreamError(session_id: $session_id) { ${SCENARIO_FIELDS} }
  }
`;

export const COMPARE_SESSION: ScenarioResult<'compareClickstreamSession'> = gql`
  mutation CompareClickstreamSession($session_id: String!) {
    compareClickstreamSession(session_id: $session_id) { ${SCENARIO_FIELDS} }
  }
`;

export const GENERATE_TEST_CASE: TypedDocumentNode<{ generateClickstreamTestCase: ClickstreamTestCase }, QueryGenerateClickstreamTestCaseArgs> = gql`
  query GenerateClickstreamTestCase($session_id: String!) {
    generateClickstreamTestCase(session_id: $session_id) { name application_key accuracy gaps steps_json cypress reproduction_steps }
  }
`;

export const EXPORT_SESSION_REPORT: TypedDocumentNode<{ exportClickstreamSessionReport: string }, QueryExportClickstreamSessionReportArgs> = gql`
  query ExportClickstreamSessionReport($session_id: String!, $reason: String!) {
    exportClickstreamSessionReport(session_id: $session_id, reason: $reason)
  }
`;
