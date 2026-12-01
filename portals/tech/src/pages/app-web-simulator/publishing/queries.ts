import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationPublishSimulatorVideoArgs,
  MutationReviewSimulatorPublicationArgs,
  MutationSubmitSimulatorPublicationArgs,
  MutationUnpublishSimulatorVideoArgs,
  QuerySimulatorPublicationArgs,
  QuerySimulatorPublicationsTableArgs,
  QuerySimulatorPublishReadinessArgs,
  SimulatorPublication,
  SimulatorReadiness,
} from '@duncit/gql-types';

export type PublicationRow = Pick<
  SimulatorPublication,
  'id' | 'target' | 'status' | 'title' | 'language' | 'audience' | 'duration_ms' | 'version' | 'requested_by_name' | 'created_at' | 'published_at'
>;

export const PUBLICATIONS_TABLE: TypedDocumentNode<
  { simulatorPublicationsTable: { rows: PublicationRow[]; total: number } },
  QuerySimulatorPublicationsTableArgs
> = gql`
  query TechSimulatorPublicationsTable($query: TableQueryInput) {
    simulatorPublicationsTable(query: $query) {
      rows {
        id
        target
        status
        title
        language
        audience
        duration_ms
        version
        requested_by_name
        created_at
        published_at
      }
      total
    }
  }
`;

export type PublicationDetail = PublicationRow &
  Pick<
    SimulatorPublication,
    | 'render_id'
    | 'project_id'
    | 'description'
    | 'topic'
    | 'application_role'
    | 'application_version'
    | 'caption'
    | 'replaces_id'
    | 'video_url'
    | 'thumbnail_url'
    | 'tutorial_id'
    | 'social_post_id'
    | 'requested_kind'
    | 'reviewer_name'
    | 'review_note'
    | 'reviewed_at'
    | 'published_by_name'
    | 'error_code'
    | 'error_message'
  >;

export const PUBLICATION: TypedDocumentNode<{ simulatorPublication: PublicationDetail }, QuerySimulatorPublicationArgs> = gql`
  query TechSimulatorPublication($id: ID!) {
    simulatorPublication(id: $id) {
      id
      target
      status
      render_id
      project_id
      title
      description
      topic
      language
      audience
      application_role
      application_version
      caption
      duration_ms
      version
      replaces_id
      video_url
      thumbnail_url
      tutorial_id
      social_post_id
      requested_by_name
      requested_kind
      reviewer_name
      review_note
      reviewed_at
      published_by_name
      published_at
      error_code
      error_message
      created_at
    }
  }
`;

export type Readiness = Pick<SimulatorReadiness, 'ready' | 'checks'>;

export const READINESS: TypedDocumentNode<{ simulatorPublishReadiness: Readiness }, QuerySimulatorPublishReadinessArgs> = gql`
  query TechSimulatorPublishReadiness($id: ID!) {
    simulatorPublishReadiness(id: $id) {
      ready
      checks {
        key
        ok
      }
    }
  }
`;

type Changed = Pick<SimulatorPublication, 'id' | 'status'>;

export const SUBMIT_PUBLICATION: TypedDocumentNode<{ submitSimulatorPublication: Changed }, MutationSubmitSimulatorPublicationArgs> = gql`
  mutation TechSimulatorSubmitPublication($id: ID!) {
    submitSimulatorPublication(id: $id) {
      id
      status
    }
  }
`;

export const REVIEW_PUBLICATION: TypedDocumentNode<{ reviewSimulatorPublication: Changed }, MutationReviewSimulatorPublicationArgs> = gql`
  mutation TechSimulatorReviewPublication($id: ID!, $input: SimulatorPublicationReviewInput!) {
    reviewSimulatorPublication(id: $id, input: $input) {
      id
      status
    }
  }
`;

export const PUBLISH_VIDEO: TypedDocumentNode<{ publishSimulatorVideo: Changed }, MutationPublishSimulatorVideoArgs> = gql`
  mutation TechSimulatorPublishVideo($id: ID!) {
    publishSimulatorVideo(id: $id) {
      id
      status
    }
  }
`;

export const UNPUBLISH_VIDEO: TypedDocumentNode<{ unpublishSimulatorVideo: Changed }, MutationUnpublishSimulatorVideoArgs> = gql`
  mutation TechSimulatorUnpublishVideo($id: ID!) {
    unpublishSimulatorVideo(id: $id) {
      id
      status
    }
  }
`;
