import { GraphQLError } from 'graphql';
import type { AuthUser, GraphQLContext } from '@context';
import { hasRole, readScope, requireRole } from '@middleware/rbac';
import { qualityActor, viaOf } from '@modules/crm/leadQuality/leadQuality.resolver';
import type { QualityActor } from '@modules/crm/leadQuality/leadQualityConfig.service';
import { STRATEGIC_READ, STRATEGIC_RW } from './strategic.constants';
import { StrategicAuditModel, type StrategicEntityDoc } from './strategic.model';

/**
 * Who may do what in Strategic Onboarding, decided here from the signed-in
 * account and nothing the caller says about itself. A city admin reads their
 * own city and no contact details; everything else needs an onboarding or CRM
 * manager.
 */

export interface StrategicViewer {
  user: AuthUser;
  /** The one city this person is held to, or null for everywhere. */
  city: string | null;
  canWrite: boolean;
  via: string;
}

const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });
const same = (one: string, two: string) => one.trim().toLowerCase() === two.trim().toLowerCase();

function viewerOf(ctx: GraphQLContext, user: AuthUser): StrategicViewer {
  const scope = readScope(ctx);
  return { user, city: scope && 'city' in scope ? scope.city : null, canWrite: hasRole(user, STRATEGIC_RW), via: viaOf(ctx) };
}

export const strategicReader = (ctx: GraphQLContext): StrategicViewer => viewerOf(ctx, requireRole(ctx, STRATEGIC_READ));
export const strategicWriter = (ctx: GraphQLContext): StrategicViewer => viewerOf(ctx, requireRole(ctx, STRATEGIC_RW));

/** A record with no known city is outside every city. */
export const isInCity = (viewer: StrategicViewer, entity: Pick<StrategicEntityDoc, 'city'>): boolean => viewer.city === null || same(viewer.city, entity.city);

export function assertInCity(viewer: StrategicViewer, entity: Pick<StrategicEntityDoc, 'city'>): void {
  if (!isInCity(viewer, entity)) throw forbidden('Out of city scope');
}

export const actorOfViewer = (viewer: StrategicViewer): Promise<QualityActor> => qualityActor(viewer.user);

export interface AuditEntry {
  action: string;
  entity_id?: string | null;
  detail?: string;
}

/** Written before the answer goes out: if it cannot be recorded, it is not done. */
export async function auditStrategic(actor: QualityActor, via: string, entry: AuditEntry): Promise<void> {
  await StrategicAuditModel.create({ action: entry.action, entity_id: entry.entity_id ?? null, detail: (entry.detail ?? '').slice(0, 500), actor, via });
}
