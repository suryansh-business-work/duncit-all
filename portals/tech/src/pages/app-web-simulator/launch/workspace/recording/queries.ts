import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationAddSimulatorRecordingMarkerArgs,
  MutationCreateSimulatorVideoProjectArgs,
  MutationStartSimulatorRecordingArgs,
  QuerySimulatorRecordingArgs,
  SimulatorRecording,
} from '@duncit/gql-types';

export type RecordingState = Pick<SimulatorRecording, 'id' | 'title' | 'status' | 'duration_ms' | 'pause_reason' | 'error_code' | 'error_message'> & {
  markers: { at_ms: number; label: string }[];
};

type OfSession = TypedDocumentNode<{ recording: RecordingState }, { session_id: string }>;

const RECORDING_FIELDS = `
  id
  title
  status
  duration_ms
  pause_reason
  error_code
  error_message
  markers { at_ms label }
`;

export const SIMULATOR_RECORDING: TypedDocumentNode<{ simulatorRecording: RecordingState }, QuerySimulatorRecordingArgs> = gql`
  query TechSimulatorSessionRecording($id: ID!) {
    simulatorRecording(id: $id) { ${RECORDING_FIELDS} }
  }
`;

export const START_RECORDING: TypedDocumentNode<{ recording: RecordingState }, MutationStartSimulatorRecordingArgs> = gql`
  mutation TechSimulatorStartRecording($session_id: ID!, $input: SimulatorRecordingStartInput) {
    recording: startSimulatorRecording(session_id: $session_id, input: $input) { ${RECORDING_FIELDS} }
  }
`;

export const PAUSE_RECORDING: OfSession = gql`
  mutation TechSimulatorPauseRecording($session_id: ID!) {
    recording: pauseSimulatorRecording(session_id: $session_id) { ${RECORDING_FIELDS} }
  }
`;

export const RESUME_RECORDING: OfSession = gql`
  mutation TechSimulatorResumeRecording($session_id: ID!) {
    recording: resumeSimulatorRecording(session_id: $session_id) { ${RECORDING_FIELDS} }
  }
`;

export const STOP_RECORDING: OfSession = gql`
  mutation TechSimulatorStopRecording($session_id: ID!) {
    recording: stopSimulatorRecording(session_id: $session_id) { ${RECORDING_FIELDS} }
  }
`;

export const RESTART_RECORDING: OfSession = gql`
  mutation TechSimulatorRestartRecording($session_id: ID!) {
    recording: restartSimulatorRecording(session_id: $session_id) { ${RECORDING_FIELDS} }
  }
`;

export const MARK_RECORDING: TypedDocumentNode<{ recording: RecordingState }, MutationAddSimulatorRecordingMarkerArgs> = gql`
  mutation TechSimulatorMarkRecording($session_id: ID!, $label: String!) {
    recording: addSimulatorRecordingMarker(session_id: $session_id, label: $label) { ${RECORDING_FIELDS} }
  }
`;

export const CREATE_VIDEO_FROM_RECORDING: TypedDocumentNode<{ createSimulatorVideoProject: { id: string } }, MutationCreateSimulatorVideoProjectArgs> = gql`
  mutation TechSimulatorVideoFromRecording($input: SimulatorProjectInput!) {
    createSimulatorVideoProject(input: $input) {
      id
    }
  }
`;
