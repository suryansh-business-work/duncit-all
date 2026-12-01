import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationAddSimulatorVoiceNoteArgs,
  MutationCreateSimulatorVideoProjectArgs,
  MutationCreateUploadLinkArgs,
  MutationDeleteSimulatorRecordingArgs,
  MutationDownloadSimulatorRecordingArgs,
  MutationReviewSimulatorRecordingArgs,
  MutationUpdateSimulatorRecordingArgs,
  QuerySimulatorRecordingArgs,
  QuerySimulatorRecordingsTableArgs,
  SimulatorFileLink,
  SimulatorMarker,
  SimulatorRecording,
  SimulatorVoiceNote,
  UploadLink,
} from '@duncit/gql-types';

export type RecordingRow = Pick<
  SimulatorRecording,
  | 'id'
  | 'title'
  | 'owner_name'
  | 'application_name'
  | 'environment'
  | 'device_name'
  | 'status'
  | 'width'
  | 'height'
  | 'upscaled'
  | 'duration_ms'
  | 'size_bytes'
  | 'privacy_status'
  | 'shared'
  | 'created_at'
>;

export const RECORDINGS_TABLE: TypedDocumentNode<
  { simulatorRecordingsTable: { rows: RecordingRow[]; total: number } },
  QuerySimulatorRecordingsTableArgs
> = gql`
  query TechSimulatorRecordingsTable($query: TableQueryInput) {
    simulatorRecordingsTable(query: $query) {
      rows {
        id
        title
        owner_name
        application_name
        environment
        device_name
        status
        width
        height
        upscaled
        duration_ms
        size_bytes
        privacy_status
        shared
        created_at
      }
      total
    }
  }
`;

export type RecordingDetail = RecordingRow &
  Pick<
    SimulatorRecording,
    | 'owner_id'
    | 'session_id'
    | 'account_label'
    | 'preset'
    | 'aspect'
    | 'fps'
    | 'native_width'
    | 'native_height'
    | 'codec'
    | 'checksum_sha256'
    | 'url'
    | 'poster_url'
    | 'pause_reason'
    | 'error_code'
    | 'error_message'
    | 'privacy_note'
    | 'privacy_reviewer_name'
    | 'privacy_reviewed_at'
    | 'retention_until'
  > & { markers: SimulatorMarker[]; voice_notes: SimulatorVoiceNote[] };

export const RECORDING: TypedDocumentNode<{ simulatorRecording: RecordingDetail }, QuerySimulatorRecordingArgs> = gql`
  query TechSimulatorRecording($id: ID!) {
    simulatorRecording(id: $id) {
      id
      title
      owner_id
      owner_name
      session_id
      application_name
      environment
      device_name
      account_label
      status
      preset
      aspect
      width
      height
      fps
      native_width
      native_height
      upscaled
      duration_ms
      size_bytes
      codec
      checksum_sha256
      url
      poster_url
      markers {
        at_ms
        label
      }
      voice_notes {
        media_id
        at_ms
        note
        created_at
      }
      pause_reason
      error_code
      error_message
      shared
      privacy_status
      privacy_note
      privacy_reviewer_name
      privacy_reviewed_at
      retention_until
      created_at
    }
  }
`;

export const UPDATE_RECORDING: TypedDocumentNode<
  { updateSimulatorRecording: Pick<SimulatorRecording, 'id' | 'title' | 'shared'> },
  MutationUpdateSimulatorRecordingArgs
> = gql`
  mutation TechSimulatorUpdateRecording($id: ID!, $input: SimulatorRecordingEditInput!) {
    updateSimulatorRecording(id: $id, input: $input) {
      id
      title
      shared
    }
  }
`;

export const REVIEW_RECORDING: TypedDocumentNode<
  {
    reviewSimulatorRecording: Pick<
      SimulatorRecording,
      'id' | 'privacy_status' | 'privacy_note' | 'privacy_reviewer_name' | 'privacy_reviewed_at'
    >;
  },
  MutationReviewSimulatorRecordingArgs
> = gql`
  mutation TechSimulatorReviewRecording($id: ID!, $input: SimulatorPrivacyReviewInput!) {
    reviewSimulatorRecording(id: $id, input: $input) {
      id
      privacy_status
      privacy_note
      privacy_reviewer_name
      privacy_reviewed_at
    }
  }
`;

export const ADD_VOICE_NOTE: TypedDocumentNode<
  { addSimulatorVoiceNote: Pick<SimulatorRecording, 'id'> & { voice_notes: SimulatorVoiceNote[] } },
  MutationAddSimulatorVoiceNoteArgs
> = gql`
  mutation TechSimulatorAddVoiceNote($id: ID!, $input: SimulatorVoiceNoteInput!) {
    addSimulatorVoiceNote(id: $id, input: $input) {
      id
      voice_notes {
        media_id
        at_ms
        note
        created_at
      }
    }
  }
`;

/** A one-time link to send a file to; the reply to the upload names the file in Uploads. */
export const VOICE_NOTE_UPLOAD_LINK: TypedDocumentNode<
  { createUploadLink: Pick<UploadLink, 'upload_id' | 'upload_url'> },
  MutationCreateUploadLinkArgs
> = gql`
  mutation TechSimulatorVoiceNoteUploadLink($folder: String, $file_name: String, $mime_type: String, $surface: String) {
    createUploadLink(folder: $folder, file_name: $file_name, mime_type: $mime_type, surface: $surface) {
      upload_id
      upload_url
    }
  }
`;

export const DOWNLOAD_RECORDING: TypedDocumentNode<
  { downloadSimulatorRecording: Pick<SimulatorFileLink, 'url' | 'file_name'> },
  MutationDownloadSimulatorRecordingArgs
> = gql`
  mutation TechSimulatorDownloadRecording($id: ID!) {
    downloadSimulatorRecording(id: $id) {
      url
      file_name
    }
  }
`;

export const DELETE_RECORDING: TypedDocumentNode<
  { deleteSimulatorRecording: boolean },
  MutationDeleteSimulatorRecordingArgs
> = gql`
  mutation TechSimulatorDeleteRecording($id: ID!) {
    deleteSimulatorRecording(id: $id)
  }
`;

export const MAKE_VIDEO: TypedDocumentNode<
  { createSimulatorVideoProject: { id: string } },
  MutationCreateSimulatorVideoProjectArgs
> = gql`
  mutation TechSimulatorMakeVideo($input: SimulatorProjectInput!) {
    createSimulatorVideoProject(input: $input) {
      id
    }
  }
`;
