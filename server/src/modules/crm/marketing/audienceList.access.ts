import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { audienceListService } from './audienceList.service';
import { requireCrmAudience } from './crmAudience/crmAudience.access';

/** Who works with audiences of Duncit accounts. */
export const AUDIENCE_ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
/** Whoever may hold a list of either kind; which kind decides the rest. */
export const LIST_ROLES = [...AUDIENCE_ADMIN_ROLES, 'CRM_MANAGER'];

/** A CRM list is refused to a seat with no CRM audience, whichever call it came through. */
export async function requireListAccess(ctx: GraphQLContext, id: string) {
  requireRole(ctx, LIST_ROLES);
  const kind = await audienceListService.kindOf(id);
  return kind === 'CRM' ? requireCrmAudience(ctx) : requireRole(ctx, AUDIENCE_ADMIN_ROLES);
}
