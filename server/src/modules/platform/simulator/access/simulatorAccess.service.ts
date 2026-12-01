import { GraphQLError } from 'graphql';
import { z } from 'zod';
import type { AuthUser, GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { auditActorName } from '@utils/audit-actor';
import { validate } from '@utils/validate';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import {
  DEFAULT_ROLE_PERMISSIONS,
  HUMAN_ONLY_PERMISSIONS,
  MANAGED_ROLES,
  OBJECT_ID,
  SIMULATOR_PERMISSIONS,
  SUPER_ADMIN,
  type ActorKind,
  type SimulatorPermission,
} from '../simulator.constants';
import { SimulatorAccessGrantModel, type ISimulatorAccessGrant } from './simulatorAccess.model';

/** Who is asking, and everything they may do. Built on the server for every operation. */
export interface SimulatorActor {
  id: string;
  email: string;
  roles: readonly string[];
  kind: Exclude<ActorKind, 'SYSTEM'>;
  permissions: ReadonlySet<SimulatorPermission>;
}

const denied = () => new GraphQLError('You do not have permission to do this in the simulator.', { extensions: { code: 'FORBIDDEN' } });

/**
 * The permissions a signed-in account holds: each role's grant (or its
 * defaults), plus the account's own. The Super Admin holds all of them, and no
 * row can take one away — that is how a wrong grant is always recoverable.
 */
export async function permissionsOf(user: Pick<AuthUser, 'id' | 'roles'>): Promise<Set<SimulatorPermission>> {
  if (user.roles.includes(SUPER_ADMIN)) return new Set(SIMULATOR_PERMISSIONS);
  const grants = await SimulatorAccessGrantModel.find({
    $or: [
      { subject_type: 'ROLE', subject: { $in: user.roles } },
      { subject_type: 'USER', subject: user.id },
    ],
  }).lean();
  const byRole = new Map(grants.filter((grant) => grant.subject_type === 'ROLE').map((grant) => [grant.subject, grant.permissions]));
  const held = new Set<SimulatorPermission>();
  for (const role of user.roles) {
    const given = byRole.get(role) ?? DEFAULT_ROLE_PERMISSIONS[role] ?? [];
    given.forEach((permission) => held.add(permission));
  }
  grants.filter((grant) => grant.subject_type === 'USER').forEach((grant) => grant.permissions.forEach((permission) => held.add(permission)));
  return held;
}

export const can = (actor: SimulatorActor, permission: SimulatorPermission): boolean => actor.permissions.has(permission);

/** Somebody who runs the simulator for everyone: they may see and stop other people's work. */
export const isSimulatorAdmin = (actor: SimulatorActor): boolean => can(actor, 'simulator.settings.manage');

export const isSuperAdmin = (actor: Pick<SimulatorActor, 'roles'>): boolean => actor.roles.includes(SUPER_ADMIN);

/** The actor behind a signed-in account. An AI acting for them loses what only a person may do. */
export async function actorOf(user: AuthUser, kind: SimulatorActor['kind']): Promise<SimulatorActor> {
  const permissions = await permissionsOf(user);
  if (kind === 'AI') HUMAN_ONLY_PERMISSIONS.forEach((permission) => permissions.delete(permission));
  return { id: user.id, email: user.email ?? '', roles: user.roles, kind, permissions };
}

async function refuse(actor: SimulatorActor, permission: SimulatorPermission, operation: string): Promise<never> {
  await recordSimulatorEvent({ category: 'SECURITY', type: 'PERMISSION_DENIED', result: 'DENIED', actor, operation, message: permission });
  throw denied();
}

/** Throws unless the actor holds the permission, and writes the refusal down. */
export async function assertCan(actor: SimulatorActor, permission: SimulatorPermission, operation: string): Promise<void> {
  if (!can(actor, permission)) await refuse(actor, permission, operation);
}

/**
 * The gate of every resolver. Deny by default: signed in, holds the permission,
 * and — for an AI acting through MCP — holds the MCP permission too. What an AI
 * did is written down before it happens.
 */
export async function requireSimulator(ctx: GraphQLContext, permission: SimulatorPermission, operation: string): Promise<SimulatorActor> {
  const user = requireAuth(ctx);
  const actor = await actorOf(user, isMcpContext(ctx) ? 'AI' : 'HUMAN');
  await assertCan(actor, permission, operation);
  if (actor.kind === 'AI') {
    await assertCan(actor, 'simulator.mcp.execute', operation);
    await recordSimulatorEvent({ category: 'MCP', type: 'TOOL_CALL', result: 'OK', actor, operation });
  }
  return actor;
}

const permissionList = z.array(z.enum(SIMULATOR_PERMISSIONS)).max(SIMULATOR_PERMISSIONS.length);

const grantInput = z
  .object({
    subject_type: z.enum(['ROLE', 'USER']),
    subject: z.string().trim().min(1).max(60),
    permissions: permissionList,
    note: z.string().trim().max(300).default(''),
  })
  .refine((input) => (input.subject_type === 'ROLE' ? MANAGED_ROLES.includes(input.subject) : OBJECT_ID.test(input.subject)), {
    path: ['subject'],
    message: 'Pick a role from the list, or a person',
  })
  .refine((input) => input.subject !== SUPER_ADMIN, { path: ['subject'], message: 'The Super Admin always has every permission' });

/** Nobody gives what they do not hold, to themselves or to anyone: what the Super Admin alone has, only the Super Admin gives. */
async function assertMayGive(input: z.infer<typeof grantInput>, actor: SimulatorActor): Promise<void> {
  const current = await SimulatorAccessGrantModel.findOne({ subject_type: input.subject_type, subject: input.subject }).lean();
  const defaults = input.subject_type === 'ROLE' ? DEFAULT_ROLE_PERMISSIONS[input.subject] : [];
  const already = new Set(current?.permissions ?? defaults);
  const beyond = input.permissions.find((permission) => !already.has(permission) && !can(actor, permission));
  if (beyond) await refuse(actor, beyond, 'saveSimulatorAccess');
}

function isDefault(role: string, permissions: readonly SimulatorPermission[]): boolean {
  const defaults = new Set(DEFAULT_ROLE_PERMISSIONS[role]);
  return permissions.length === defaults.size && permissions.every((permission) => defaults.has(permission));
}

const toPub = async (grant: ISimulatorAccessGrant) => ({
  id: String(grant._id),
  subject_type: grant.subject_type,
  subject: grant.subject,
  subject_name: grant.subject_type === 'USER' ? await auditActorName(grant.subject) : grant.subject,
  permissions: [...grant.permissions],
  note: grant.note,
  updated_by_name: grant.updated_by_id ? await auditActorName(grant.updated_by_id) : '',
  updated_at: grant.updated_at.toISOString(),
});

export const simulatorAccessService = {
  mine: (actor: SimulatorActor) => ({ user_id: actor.id, actor_kind: actor.kind, permissions: [...actor.permissions], is_admin: isSimulatorAdmin(actor) }),

  /** Every role with what it has now and what it has by default, and everybody given something of their own. */
  async overview() {
    const grants = await SimulatorAccessGrantModel.find().sort({ subject_type: 1, subject: 1 });
    const byRole = new Map(grants.filter((grant) => grant.subject_type === 'ROLE').map((grant) => [grant.subject, grant]));
    const roles = MANAGED_ROLES.map((role) => {
      const defaults = role === SUPER_ADMIN ? SIMULATOR_PERMISSIONS : DEFAULT_ROLE_PERMISSIONS[role];
      const grant = byRole.get(role);
      return { role, permissions: [...(grant?.permissions ?? defaults)], default_permissions: [...defaults], customized: Boolean(grant), locked: role === SUPER_ADMIN };
    });
    const people = await Promise.all(grants.filter((grant) => grant.subject_type === 'USER').map(toPub));
    return { permissions: [...SIMULATOR_PERMISSIONS], human_only: [...HUMAN_ONLY_PERMISSIONS], roles, people };
  },

  async save(raw: unknown, actor: SimulatorActor) {
    const input = await validate(grantInput, raw);
    await assertMayGive(input, actor);
    const grant = await SimulatorAccessGrantModel.findOneAndUpdate(
      { subject_type: input.subject_type, subject: input.subject },
      { $set: { permissions: [...new Set(input.permissions)], note: input.note, updated_by_id: actor.id } },
      { new: true, upsert: true }
    );
    // A role given exactly its defaults has nothing of its own: it follows them again, also when they change.
    if (input.subject_type === 'ROLE' && isDefault(input.subject, grant.permissions)) await SimulatorAccessGrantModel.deleteOne({ _id: grant._id });
    await recordSimulatorEvent({
      category: 'SECURITY',
      type: 'ACCESS_CHANGED',
      result: 'OK',
      actor,
      operation: 'saveSimulatorAccess',
      data: { subject_type: input.subject_type, subject: input.subject, permissions: input.permissions.length },
    });
    return toPub(grant);
  },

  /** Back to the defaults (a role), or to nothing of their own (a person). */
  async remove(id: string, actor: SimulatorActor) {
    const grant = OBJECT_ID.test(id) ? await SimulatorAccessGrantModel.findByIdAndDelete(id) : null;
    if (!grant) throw new GraphQLError('That access entry no longer exists.', { extensions: { code: 'NOT_FOUND' } });
    await recordSimulatorEvent({
      category: 'SECURITY',
      type: 'ACCESS_REMOVED',
      result: 'OK',
      actor,
      operation: 'removeSimulatorAccess',
      data: { subject_type: grant.subject_type, subject: grant.subject },
    });
    return true;
  },
};
