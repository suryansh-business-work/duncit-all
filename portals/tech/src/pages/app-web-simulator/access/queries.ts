import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationRemoveSimulatorAccessArgs,
  MutationSaveSimulatorAccessArgs,
  SimulatorAccessOverview,
  SimulatorPersonAccess,
  SimulatorRoleAccess,
} from '@duncit/gql-types';

export type RoleAccess = Omit<SimulatorRoleAccess, '__typename'>;
export type PersonAccess = Omit<SimulatorPersonAccess, '__typename'>;
export type AccessOverview = Pick<SimulatorAccessOverview, 'permissions' | 'human_only'> & { roles: RoleAccess[]; people: PersonAccess[] };

export const ACCESS_OVERVIEW: TypedDocumentNode<{ simulatorAccessOverview: AccessOverview }> = gql`
  query TechSimulatorAdminAccess {
    simulatorAccessOverview {
      permissions
      human_only
      roles {
        role
        permissions
        default_permissions
        customized
        locked
      }
      people {
        id
        subject_type
        subject
        subject_name
        permissions
        note
        updated_by_name
        updated_at
      }
    }
  }
`;

export const SAVE_ACCESS: TypedDocumentNode<{ saveSimulatorAccess: Pick<SimulatorPersonAccess, 'id'> }, MutationSaveSimulatorAccessArgs> = gql`
  mutation TechSimulatorAdminSaveAccess($input: SimulatorAccessInput!) {
    saveSimulatorAccess(input: $input) {
      id
    }
  }
`;

export const REMOVE_ACCESS: TypedDocumentNode<{ removeSimulatorAccess: boolean }, MutationRemoveSimulatorAccessArgs> = gql`
  mutation TechSimulatorAdminRemoveAccess($id: ID!) {
    removeSimulatorAccess(id: $id)
  }
`;
