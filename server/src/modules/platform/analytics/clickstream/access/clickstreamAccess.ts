import { GraphQLError } from 'graphql';
import type { AuthUser, GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { recordClickstreamAudit, type AuditActorRef } from '../audit/clickstreamAudit.recorder';
import {
  CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS,
  CLICKSTREAM_HUMAN_ONLY,
  CLICKSTREAM_PERMISSIONS,
  type ClickstreamPermission,
} from '../clickstream.permissions';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { ClickstreamAccessGrantModel } from './clickstreamAccess.model';

export const SUPER_ADMIN = 'SUPER_ADMIN';

/** Who is asking and everything they may do — built on the server for every operation. */
export interface ClickstreamActor extends AuditActorRef {
  roles: readonly string[];
  kind: 'HUMAN' | 'AI';
  permissions: ReadonlySet<ClickstreamPermission>;
}

const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });

/**
 * The permissions an account holds: each role's grant (or its defaults), plus
 * the account's own unexpired grant. The Super Admin holds all of them and no
 * row can take one away, so a wrong grant is always recoverable.
 */
export async function clickstreamPermissionsOf(user: Pick<AuthUser, 'id' | 'roles'>, now = new Date()): Promise<Set<ClickstreamPermission>> {
  if (user.roles.includes(SUPER_ADMIN)) return new Set(CLICKSTREAM_PERMISSIONS);
  const grants = await ClickstreamAccessGrantModel.find({
    $or: [
      { subject_type: 'ROLE', subject: { $in: user.roles } },
      { subject_type: 'USER', subject: user.id },
    ],
  }).lean();
  const byRole = new Map(grants.filter((grant) => grant.subject_type === 'ROLE').map((grant) => [grant.subject, grant.permissions]));
  const held = new Set<ClickstreamPermission>();
  for (const role of user.roles) {
    (byRole.get(role) ?? CLICKSTREAM_DEFAULT_ROLE_PERMISSIONS[role] ?? []).forEach((permission) => held.add(permission));
  }
  grants
    .filter((grant) => grant.subject_type === 'USER' && (!grant.expires_at || grant.expires_at > now))
    .forEach((grant) => grant.permissions.forEach((permission) => held.add(permission)));
  return held;
}

/** The actor behind a signed-in account. An AI acting for them loses what only a person may do. */
export async function clickstreamActorOf(user: AuthUser, kind: ClickstreamActor['kind']): Promise<ClickstreamActor> {
  const permissions = await clickstreamPermissionsOf(user);
  if (kind === 'AI') CLICKSTREAM_HUMAN_ONLY.forEach((permission) => permissions.delete(permission));
  return { id: user.id, roles: user.roles, kind, permissions };
}

export const clickstreamCan = (actor: ClickstreamActor, permission: ClickstreamPermission): boolean => actor.permissions.has(permission);

async function refuse(actor: ClickstreamActor, operation: string, message: string): Promise<never> {
  await recordClickstreamAudit({ category: 'SECURITY', action: operation, outcome: 'DENIED', actor, message });
  throw forbidden(message);
}

/** Throws (and writes the refusal down) unless the actor holds the permission. */
export async function assertClickstream(actor: ClickstreamActor, permission: ClickstreamPermission, operation: string): Promise<void> {
  if (!clickstreamCan(actor, permission)) await refuse(actor, operation, `Missing permission ${permission}`);
}

/**
 * The gate of every Clickstream resolver. Deny by default: signed in, holds the
 * permission, and — for an AI acting through MCP — holds the MCP permission
 * while the MCP Analytics Access switch is on.
 */
export async function requireClickstream(ctx: GraphQLContext, permission: ClickstreamPermission, operation: string): Promise<ClickstreamActor> {
  const user = requireAuth(ctx);
  const actor = await clickstreamActorOf(user, isMcpContext(ctx) ? 'AI' : 'HUMAN');
  if (actor.kind === 'AI') {
    if (!(await isServerFeatureOn('mcp_access'))) await refuse(actor, operation, 'MCP Analytics Access is switched off in Clickstream configuration');
    await assertClickstream(actor, 'clickstream.mcp.access', operation);
  }
  await assertClickstream(actor, permission, operation);
  return actor;
}
