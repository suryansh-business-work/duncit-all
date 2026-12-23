import { GraphQLError } from 'graphql';
import { Types, isObjectIdOrHexString } from 'mongoose';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { HrEmployeeModel } from '@modules/hr/employee/employee.model';
import { NOTETAKER_ADMIN_ROLES, NOTETAKER_SOURCES, SOURCE_ROLES, type NotetakerSource } from './notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';

const forbidden = () => new GraphQLError('Access Denied', { extensions: { code: 'FORBIDDEN' } });
const notFound = () => new GraphQLError('That meeting does not exist any more.', { extensions: { code: 'NOT_FOUND' } });

const isAdmin = (user: AuthUser) => hasRole(user, NOTETAKER_ADMIN_ROLES);

/** The caller may use this console's notetaker at all. */
export function assertSource(user: AuthUser, source: NotetakerSource): void {
  if (!isAdmin(user) && !hasRole(user, SOURCE_ROLES[source].use)) throw forbidden();
}

/** The caller uses at least one console's notetaker (their own calendar connection belongs to all of them). */
export function assertAnySource(user: AuthUser): void {
  if (!isAdmin(user) && !NOTETAKER_SOURCES.some((source) => hasRole(user, SOURCE_ROLES[source].use))) throw forbidden();
}

/** The caller sees every meeting of the console, not just their own (and their team's). */
export const seesAll = (user: AuthUser, source: NotetakerSource): boolean => isAdmin(user) || hasRole(user, SOURCE_ROLES[source].all);

/** The users whose Employee meetings this person also sees: their direct reports. */
async function reportUserIds(userId: string): Promise<Types.ObjectId[]> {
  const me = await HrEmployeeModel.findOne({ user_id: new Types.ObjectId(userId) }).select('_id').lean();
  if (!me) return [];
  const reports = await HrEmployeeModel.find({ 'job.manager_id': me._id }).select('user_id').lean();
  return reports.map((r) => r.user_id);
}

/** Whose meetings the caller sees in one console; null = everyone's. */
export async function visibleOwners(user: AuthUser, source: NotetakerSource): Promise<Types.ObjectId[] | null> {
  assertSource(user, source);
  if (seesAll(user, source)) return null;
  const owners = [new Types.ObjectId(user.id)];
  if (source === 'EMPLOYEE') owners.push(...(await reportUserIds(user.id)));
  return owners;
}

/** The Mongo filter of the meetings the caller may see in one console. */
export async function visibleFilter(user: AuthUser, source: NotetakerSource): Promise<Record<string, unknown>> {
  const owners = await visibleOwners(user, source);
  return owners ? { source, owner_id: { $in: owners } } : { source };
}

/** A meeting the caller may read; a meeting they may not is reported as missing, never as someone else's. */
export async function readableMeeting(user: AuthUser, id: string): Promise<LeanNotetakerMeeting> {
  // Deny by default: someone who uses no console's notetaker is refused before any meeting is looked up.
  assertAnySource(user);
  if (!isObjectIdOrHexString(id)) throw notFound();
  const meeting = await NotetakerMeetingModel.findById(id).lean<LeanNotetakerMeeting>();
  if (!meeting) throw notFound();
  if (!isAdmin(user) && !hasRole(user, SOURCE_ROLES[meeting.source].use)) throw notFound();
  const owners = await visibleOwners(user, meeting.source);
  if (owners && !owners.some((owner) => owner.equals(meeting.owner_id))) throw notFound();
  return meeting;
}

/** A meeting the caller may change: its owner, or someone who sees every meeting of the console. A manager reading a report's meeting may not edit it. */
export async function writableMeeting(user: AuthUser, id: string): Promise<LeanNotetakerMeeting> {
  const meeting = await readableMeeting(user, id);
  if (!seesAll(user, meeting.source) && !meeting.owner_id.equals(user.id)) throw forbidden();
  return meeting;
}
