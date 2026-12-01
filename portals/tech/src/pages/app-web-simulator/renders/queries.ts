import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationCancelSimulatorRenderArgs,
  MutationCreateSimulatorPublicationArgs,
  MutationRetrySimulatorRenderArgs,
  QuerySimulatorPublicationsTableArgs,
  QuerySimulatorRenderArgs,
  QuerySimulatorRendersTableArgs,
  SimulatorPublication,
  SimulatorRender,
  SimulatorTopic,
} from '@duncit/gql-types';

export type RenderRow = Pick<
  SimulatorRender,
  | 'id'
  | 'project_name'
  | 'revision'
  | 'owner_name'
  | 'status'
  | 'progress'
  | 'width'
  | 'height'
  | 'fps'
  | 'attempts'
  | 'duration_ms'
  | 'size_bytes'
  | 'error_code'
  | 'created_at'
  | 'finished_at'
>;

export const RENDERS_TABLE: TypedDocumentNode<
  { simulatorRendersTable: { rows: RenderRow[]; total: number } },
  QuerySimulatorRendersTableArgs
> = gql`
  query TechSimulatorRendersTable($query: TableQueryInput) {
    simulatorRendersTable(query: $query) {
      rows {
        id
        project_name
        revision
        owner_name
        status
        progress
        width
        height
        fps
        attempts
        duration_ms
        size_bytes
        error_code
        created_at
        finished_at
      }
      total
    }
  }
`;

export type RenderDetail = RenderRow &
  Pick<
    SimulatorRender,
    'project_id' | 'codec' | 'checksum_sha256' | 'url' | 'poster_url' | 'subtitles_url' | 'error_message' | 'started_at'
  >;

export const RENDER: TypedDocumentNode<{ simulatorRender: RenderDetail }, QuerySimulatorRenderArgs> = gql`
  query TechSimulatorRender($id: ID!) {
    simulatorRender(id: $id) {
      id
      project_id
      project_name
      revision
      owner_name
      status
      progress
      width
      height
      fps
      attempts
      duration_ms
      size_bytes
      codec
      checksum_sha256
      url
      poster_url
      subtitles_url
      error_code
      error_message
      created_at
      started_at
      finished_at
    }
  }
`;

type Changed = Pick<SimulatorRender, 'id' | 'status' | 'progress'>;

export const CANCEL_RENDER: TypedDocumentNode<{ cancelSimulatorRender: Changed }, MutationCancelSimulatorRenderArgs> = gql`
  mutation TechSimulatorCancelRender($id: ID!) {
    cancelSimulatorRender(id: $id) {
      id
      status
      progress
    }
  }
`;

export const RETRY_RENDER: TypedDocumentNode<{ retrySimulatorRender: Changed }, MutationRetrySimulatorRenderArgs> = gql`
  mutation TechSimulatorRetryRender($id: ID!) {
    retrySimulatorRender(id: $id) {
      id
      status
      progress
    }
  }
`;

export const PUBLISH_TOPICS: TypedDocumentNode<{ simulatorPublishTopics: Pick<SimulatorTopic, 'key' | 'label'>[] }, Record<string, never>> = gql`
  query TechSimulatorPublishTopics {
    simulatorPublishTopics {
      key
      label
    }
  }
`;

export type PublishedRow = Pick<SimulatorPublication, 'id' | 'title' | 'version'>;

/** The learnings a new one may take the place of. */
export const PUBLISHED_LEARNINGS: TypedDocumentNode<
  { simulatorPublicationsTable: { rows: PublishedRow[] } },
  QuerySimulatorPublicationsTableArgs
> = gql`
  query TechSimulatorPublishedLearnings($query: TableQueryInput) {
    simulatorPublicationsTable(query: $query) {
      rows {
        id
        title
        version
      }
    }
  }
`;

export const CREATE_PUBLICATION: TypedDocumentNode<
  { createSimulatorPublication: Pick<SimulatorPublication, 'id'> },
  MutationCreateSimulatorPublicationArgs
> = gql`
  mutation TechSimulatorCreatePublication($input: SimulatorPublicationInput!) {
    createSimulatorPublication(input: $input) {
      id
    }
  }
`;
