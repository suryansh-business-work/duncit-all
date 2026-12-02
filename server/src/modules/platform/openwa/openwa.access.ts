import { GraphQLError } from 'graphql';
import type { AuthUser, GraphQLContext } from '@context';
import { hasRole, requireAuth } from '@middleware/rbac';
import type { CapabilityAccess } from './capabilities/registry';
import type { OpenWaSettings } from './openwa.settings';

/**
 * Who may do what with the gateway. Deny by default: Super Admin always may; anyone else needs a seat
 * named in the settings' list for that level (read, write, destructive). The checks run on the server
 * for every call, whichever console or AI client sent it.
 */

const SUPER = 'SUPER_ADMIN';
/** Who may open Tech › OpenWA's settings, coverage and diagnostics at all. */
export const OPENWA_MANAGE: readonly string[] = [SUPER, 'TECH_MANAGER'];

const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });

export function rolesFor(level: CapabilityAccess, settings: OpenWaSettings): readonly string[] {
  if (level === 'READ') return [SUPER, ...settings.read_roles];
  if (level === 'WRITE') return [SUPER, ...settings.write_roles];
  return [SUPER, ...settings.destructive_roles];
}

export const mayRun = (user: AuthUser, level: CapabilityAccess, settings: OpenWaSettings): boolean => hasRole(user, rolesFor(level, settings));

/** The signed-in person, when their seat may run this level; refused otherwise. */
export function requireLevel(ctx: GraphQLContext, level: CapabilityAccess, settings: OpenWaSettings): AuthUser {
  const user = requireAuth(ctx);
  if (!mayRun(user, level, settings)) {
    throw forbidden(`Your role may not ${level === 'READ' ? 'read from' : 'change'} the WhatsApp gateway. Ask a Super Admin (Tech › OpenWA › Settings).`);
  }
  return user;
}

export function requireManager(ctx: GraphQLContext): AuthUser {
  const user = requireAuth(ctx);
  if (!hasRole(user, OPENWA_MANAGE)) throw forbidden('Only Tech can manage the WhatsApp gateway.');
  return user;
}

export const isSuperAdmin = (user: AuthUser): boolean => hasRole(user, [SUPER]);

/** PORTAL for a console, MCP for an AI client acting for the person (execute-as-user tags it). */
export const viaOf = (ctx: GraphQLContext): 'PORTAL' | 'MCP' => (ctx.client?.app === 'mcp-tools' ? 'MCP' : 'PORTAL');
