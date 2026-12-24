import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { notFound, toObjectId } from './tutorial.mappers';
import { canWatchStaffPortal, isStaffLearningPortal, type StaffLearningPortal } from './tutorial.audience';
import { LEARNING_STAFF_ROLES } from './learning.constants';

/** The fields of a person the Learning reports show: name, email and the roles that decide what they may watch. */
export const PERSON_FIELDS = 'profile.first_name profile.last_name auth.email metadata.role_keys';

export interface PersonDoc {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null } | null;
  auth?: { email?: string | null } | null;
  metadata?: { role_keys?: string[] | null } | null;
}

export interface Person {
  id: string;
  oid: Types.ObjectId;
  name: string;
  email: string | null;
  roles: string[];
}

export function toPerson(doc: PersonDoc): Person {
  const email = doc.auth?.email || null;
  const name = `${doc.profile?.first_name ?? ''} ${doc.profile?.last_name ?? ''}`.trim();
  return { id: String(doc._id), oid: doc._id, name: name || email || '', email, roles: [...(doc.metadata?.role_keys ?? [])] };
}

/** One account that is not deleted; to a report anyone else does not exist. */
export async function loadPerson(userId: string): Promise<Person> {
  const doc = await UserModel.findOne({ _id: toObjectId(userId, 'user_id'), 'metadata.deleted_at': null })
    .select(PERSON_FIELDS)
    .lean<PersonDoc | null>();
  if (!doc) throw notFound('User');
  return toPerson(doc);
}

/** The portal a report is asked for: a known staff portal, or null for all of them. */
export function knownPortal(portal: string | null | undefined): StaffLearningPortal | null {
  const key = portal?.trim().toLowerCase();
  if (!key) return null;
  if (!isStaffLearningPortal(key)) {
    throw new GraphQLError('Pick the portal from the list', { extensions: { code: 'BAD_USER_INPUT', field: 'portal' } });
  }
  return key;
}

/** The staff roles that may watch at least one of these portals' videos: who a team of those portals is made of. */
export const rolesWatching = (portals: readonly string[]): string[] =>
  LEARNING_STAFF_ROLES.filter((role) => portals.some((portal) => canWatchStaffPortal(portal, [role])));
