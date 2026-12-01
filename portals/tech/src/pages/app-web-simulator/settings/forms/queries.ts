import { gql, type TypedDocumentNode } from '@apollo/client';
import type { Coworker, PublicRole, QueryCoworkersArgs } from '@duncit/gql-types';

export type Person = Pick<Coworker, 'id' | 'name' | 'email'>;

/** Staff by name or email: the same directory the console's chat reads. */
export const PEOPLE: TypedDocumentNode<{ coworkers: Person[] }, QueryCoworkersArgs> = gql`
  query TechSimulatorAdminPeople($search: String) {
    coworkers(search: $search) {
      id
      name
      email
    }
  }
`;

export const ROLES: TypedDocumentNode<{ publicRoles: Pick<PublicRole, 'key' | 'name'>[] }> = gql`
  query TechSimulatorAdminRoles {
    publicRoles {
      key
      name
    }
  }
`;
