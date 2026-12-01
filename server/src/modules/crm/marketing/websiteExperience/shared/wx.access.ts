import type { GraphQLContext } from '@context';
import { hasRole, requireAuth, requireRole } from '@middleware/rbac';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import type { WxActor, WxKind } from './wx.types';

/**
 * Who may do what. Duncit's access is by role, so each permission is the list
 * of roles that hold it; campaigns and occasions have their own, and every
 * resolver asks for exactly one. An editor writes and reads; what visitors see
 * is a manager's decision.
 */
export const WX_PERMISSIONS = [
  'CAMPAIGN_VIEW',
  'CAMPAIGN_CREATE',
  'CAMPAIGN_EDIT',
  'CAMPAIGN_PUBLISH',
  'CAMPAIGN_ANALYTICS',
  'OCCASION_VIEW',
  'OCCASION_CREATE',
  'OCCASION_EDIT',
  'OCCASION_PUBLISH',
  'OCCASION_ANALYTICS',
  'EMERGENCY_SWITCH',
] as const;
export type WxPermission = (typeof WX_PERMISSIONS)[number];

const PUBLISHERS: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
const EDITORS: readonly string[] = [...PUBLISHERS, 'MARKETING_EDITOR'];
const SWITCHERS: readonly string[] = ['SUPER_ADMIN', 'MARKETING_MANAGER'];

const ROLES: Readonly<Record<WxPermission, readonly string[]>> = {
  CAMPAIGN_VIEW: EDITORS,
  CAMPAIGN_CREATE: EDITORS,
  CAMPAIGN_EDIT: EDITORS,
  CAMPAIGN_PUBLISH: PUBLISHERS,
  CAMPAIGN_ANALYTICS: EDITORS,
  OCCASION_VIEW: EDITORS,
  OCCASION_CREATE: EDITORS,
  OCCASION_EDIT: EDITORS,
  OCCASION_PUBLISH: PUBLISHERS,
  OCCASION_ANALYTICS: EDITORS,
  EMERGENCY_SWITCH: SWITCHERS,
};

/** The caller, refused unless they hold the permission. */
export function requireWx(ctx: GraphQLContext, permission: WxPermission): WxActor {
  const user = requireRole(ctx, ROLES[permission]);
  return { id: user.id, via: isMcpContext(ctx) ? 'MCP' : 'PORTAL' };
}

/** Either system's view: the websites, the registry and the health are both teams' to read. */
export const requireAnyView = (ctx: GraphQLContext): WxActor => requireWx(ctx, 'CAMPAIGN_VIEW');

export function permissionsOf(ctx: GraphQLContext): WxPermission[] {
  const user = requireAuth(ctx);
  return WX_PERMISSIONS.filter((permission) => hasRole(user, ROLES[permission]));
}

/** A resolver that asks for one permission, then runs as the person who holds it. */
export const may =
  <A, R>(permission: WxPermission, run: (args: A, actor: WxActor, ctx: GraphQLContext) => R) =>
  (_parent: unknown, args: A, ctx: GraphQLContext): R =>
    run(args, requireWx(ctx, permission), ctx);

export const viewPermission = (kind: WxKind): WxPermission => (kind === 'CAMPAIGN' ? 'CAMPAIGN_VIEW' : 'OCCASION_VIEW');
