import { gql, type TypedDocumentNode } from '@apollo/client';
import type { ClickstreamAccessOverview, ClickstreamPersonAccess, MutationSaveClickstreamAccessArgs } from '@duncit/gql-types';

export type { ClickstreamPersonAccess, ClickstreamRoleAccess } from '@duncit/gql-types';

export const CLICKSTREAM_ACCESS: TypedDocumentNode<{ getClickstreamAccess: ClickstreamAccessOverview }> = gql`
  query ClickstreamAccess {
    getClickstreamAccess {
      permissions
      human_only
      roles { role permissions default_permissions customized locked }
      people { id subject_type subject subject_name permissions note expires_at updated_by_name updated_at }
    }
  }
`;

export const SAVE_CLICKSTREAM_ACCESS: TypedDocumentNode<{ saveClickstreamAccess: ClickstreamPersonAccess }, MutationSaveClickstreamAccessArgs> = gql`
  mutation SaveClickstreamAccess($input: ClickstreamAccessInput!) {
    saveClickstreamAccess(input: $input) { id subject_type subject subject_name permissions note expires_at updated_by_name updated_at }
  }
`;

export const REMOVE_CLICKSTREAM_ACCESS: TypedDocumentNode<{ removeClickstreamAccess: boolean }, { id: string }> = gql`
  mutation RemoveClickstreamAccess($id: ID!) {
    removeClickstreamAccess(id: $id)
  }
`;
