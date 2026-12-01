import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationAddSimulatorVideoAssetArgs,
  MutationAddSimulatorVideoRecordingArgs,
  MutationAutoEditSimulatorVideoArgs,
  MutationCreateSimulatorVideoProjectArgs,
  MutationRenderSimulatorVideoArgs,
  MutationRestoreSimulatorVideoArgs,
  MutationSaveSimulatorTimelineArgs,
  QuerySimulatorRecordingsTableArgs,
  QuerySimulatorVideoEstimateArgs,
  QuerySimulatorVideoProjectArgs,
  QuerySimulatorVideoProjectsTableArgs,
  QuerySimulatorVideoVersionsArgs,
  QueryUploadedFilesTableArgs,
  SimulatorProject,
  SimulatorProjectAsset,
  SimulatorProjectInteraction,
  SimulatorProjectRecording,
  SimulatorProjectRow,
  SimulatorProjectVersion,
  SimulatorRecording,
  SimulatorRender,
  SimulatorVideoEstimate,
  UploadedFile,
} from '@duncit/gql-types';

export type VideoRow = Pick<SimulatorProjectRow, 'id' | 'name' | 'owner_name' | 'shared' | 'recordings' | 'updated_at'>;

export const VIDEOS_TABLE: TypedDocumentNode<{ simulatorVideoProjectsTable: { rows: VideoRow[]; total: number } }, QuerySimulatorVideoProjectsTableArgs> = gql`
  query TechSimulatorVideosTable($query: TableQueryInput) {
    simulatorVideoProjectsTable(query: $query) {
      rows {
        id
        name
        owner_name
        shared
        recordings
        updated_at
      }
      total
    }
  }
`;

export type RecordingRow = Pick<SimulatorRecording, 'id' | 'title' | 'application_name' | 'environment' | 'duration_ms' | 'privacy_status' | 'created_at'>;

export const PICK_RECORDINGS_TABLE: TypedDocumentNode<{ simulatorRecordingsTable: { rows: RecordingRow[]; total: number } }, QuerySimulatorRecordingsTableArgs> = gql`
  query TechSimulatorPickRecordingsTable($query: TableQueryInput) {
    simulatorRecordingsTable(query: $query) {
      rows {
        id
        title
        application_name
        environment
        duration_ms
        privacy_status
        created_at
      }
      total
    }
  }
`;

export type UploadRow = Pick<UploadedFile, 'id' | 'file_name' | 'mime_type' | 'size_bytes' | 'created_at'>;

/** Files in Uploads. Reading the list needs the Uploads read roles as well as the simulator's own permission. */
export const PICK_UPLOADS_TABLE: TypedDocumentNode<{ uploadedFilesTable: { rows: UploadRow[]; total: number } }, QueryUploadedFilesTableArgs> = gql`
  query TechSimulatorPickUploadsTable($query: TableQueryInput) {
    uploadedFilesTable(query: $query) {
      rows {
        id
        file_name
        mime_type
        size_bytes
        created_at
      }
      total
    }
  }
`;

export const CREATE_VIDEO: TypedDocumentNode<{ createSimulatorVideoProject: Pick<SimulatorProject, 'id'> }, MutationCreateSimulatorVideoProjectArgs> = gql`
  mutation TechSimulatorCreateVideo($input: SimulatorProjectInput!) {
    createSimulatorVideoProject(input: $input) {
      id
    }
  }
`;

export type ProjectRecording = Pick<SimulatorProjectRecording, 'id' | 'title' | 'duration_ms' | 'width' | 'height' | 'url'> & {
  interactions: Pick<SimulatorProjectInteraction, 'at_ms' | 'type' | 'x' | 'y'>[];
};

export type ProjectAsset = Pick<SimulatorProjectAsset, 'id' | 'kind' | 'name' | 'duration_ms' | 'url'>;

export interface VideoProject extends Pick<SimulatorProject, 'id' | 'name' | 'revision' | 'timeline_json'> {
  recordings: ProjectRecording[];
  assets: ProjectAsset[];
}

const VIDEO_FIELDS = gql`
  fragment TechSimulatorVideoFields on SimulatorProject {
    id
    name
    revision
    timeline_json
    recordings {
      id
      title
      duration_ms
      width
      height
      url
      interactions {
        at_ms
        type
        x
        y
      }
    }
    assets {
      id
      kind
      name
      duration_ms
      url
    }
  }
`;

export const VIDEO: TypedDocumentNode<{ simulatorVideoProject: VideoProject }, QuerySimulatorVideoProjectArgs> = gql`
  query TechSimulatorVideo($id: ID!) {
    simulatorVideoProject(id: $id) {
      ...TechSimulatorVideoFields
    }
  }
  ${VIDEO_FIELDS}
`;

/** Asks for no recordings or sounds: a save must not hand the player new links and make it load them again. */
export const SAVE_TIMELINE: TypedDocumentNode<{ saveSimulatorTimeline: Pick<SimulatorProject, 'id' | 'revision' | 'timeline_json'> }, MutationSaveSimulatorTimelineArgs> = gql`
  mutation TechSimulatorSaveTimeline($id: ID!, $input: SimulatorTimelineInput!) {
    saveSimulatorTimeline(id: $id, input: $input) {
      id
      revision
      timeline_json
    }
  }
`;

export const AUTO_EDIT: TypedDocumentNode<{ autoEditSimulatorVideo: VideoProject }, MutationAutoEditSimulatorVideoArgs> = gql`
  mutation TechSimulatorAutoEdit($id: ID!, $input: SimulatorAutoEditInput!) {
    autoEditSimulatorVideo(id: $id, input: $input) {
      ...TechSimulatorVideoFields
    }
  }
  ${VIDEO_FIELDS}
`;

export const ADD_RECORDING: TypedDocumentNode<{ addSimulatorVideoRecording: VideoProject }, MutationAddSimulatorVideoRecordingArgs> = gql`
  mutation TechSimulatorAddRecording($id: ID!, $recording_id: ID!) {
    addSimulatorVideoRecording(id: $id, recording_id: $recording_id) {
      ...TechSimulatorVideoFields
    }
  }
  ${VIDEO_FIELDS}
`;

export const ADD_ASSET: TypedDocumentNode<{ addSimulatorVideoAsset: VideoProject }, MutationAddSimulatorVideoAssetArgs> = gql`
  mutation TechSimulatorAddAsset($id: ID!, $input: SimulatorAssetInput!) {
    addSimulatorVideoAsset(id: $id, input: $input) {
      ...TechSimulatorVideoFields
    }
  }
  ${VIDEO_FIELDS}
`;

export const RESTORE_VIDEO: TypedDocumentNode<{ restoreSimulatorVideo: VideoProject }, MutationRestoreSimulatorVideoArgs> = gql`
  mutation TechSimulatorRestoreVideo($id: ID!, $revision: Int!) {
    restoreSimulatorVideo(id: $id, revision: $revision) {
      ...TechSimulatorVideoFields
    }
  }
  ${VIDEO_FIELDS}
`;

export const VERSIONS: TypedDocumentNode<
  { simulatorVideoVersions: Pick<SimulatorProjectVersion, 'revision' | 'note' | 'saved_by_name' | 'created_at'>[] },
  QuerySimulatorVideoVersionsArgs
> = gql`
  query TechSimulatorVideoVersions($id: ID!) {
    simulatorVideoVersions(id: $id) {
      revision
      note
      saved_by_name
      created_at
    }
  }
`;

export const ESTIMATE: TypedDocumentNode<
  { simulatorVideoEstimate: Pick<SimulatorVideoEstimate, 'video_seconds' | 'render_minutes' | 'output_mb'> },
  QuerySimulatorVideoEstimateArgs
> = gql`
  query TechSimulatorVideoEstimate($id: ID!) {
    simulatorVideoEstimate(id: $id) {
      video_seconds
      render_minutes
      output_mb
    }
  }
`;

export const RENDER_VIDEO: TypedDocumentNode<{ renderSimulatorVideo: Pick<SimulatorRender, 'id' | 'status'> }, MutationRenderSimulatorVideoArgs> = gql`
  mutation TechSimulatorRenderVideo($id: ID!, $input: SimulatorRenderInput) {
    renderSimulatorVideo(id: $id, input: $input) {
      id
      status
    }
  }
`;

/** Remotion's licence belongs to the deployment (Tech, Environment, Remotion); it takes the key in client code. */
export const REMOTION_LICENSE: TypedDocumentNode<{ publicClientConfig: { remotion_license_key?: string | null } | null }> = gql`
  query TechSimulatorRemotionLicense {
    publicClientConfig {
      remotion_license_key
    }
  }
`;
