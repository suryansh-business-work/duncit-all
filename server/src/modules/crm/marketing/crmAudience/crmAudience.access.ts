import type { GraphQLContext } from '@context';
import { hasRole, requireRole } from '@middleware/rbac';

/**
 * CRM leads are the CRM's. A marketer builds an audience out of them and sees
 * names and counts; the contacts stay masked unless the person may open the CRM
 * itself. CITY_ADMIN passes the other marketing gates but has no CRM seat, so
 * it has no CRM audience either.
 */
export const CRM_AUDIENCE_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'CRM_MANAGER'];
/** A WhatsApp send picks one of these lists too. */
export const CRM_AUDIENCE_SEND_ROLES = [...CRM_AUDIENCE_ROLES, 'COMMUNICATIONS_MANAGER'];
const READS_CONTACTS = ['SUPER_ADMIN', 'CRM_MANAGER'];

/** The caller, refused unless they may work with CRM audiences. */
export const requireCrmAudience = (ctx: GraphQLContext) => requireRole(ctx, CRM_AUDIENCE_ROLES);

/** Whether the caller sees a lead's address and number in full. */
export const readsContacts = (ctx: GraphQLContext): boolean => Boolean(ctx.user && hasRole(ctx.user, READS_CONTACTS));

/** What the caller sees of a contact found in another record: the contact itself, and the CRM lead it was on. */
export const contactView = (ctx: GraphQLContext) => ({ full: readsContacts(ctx), crm: Boolean(ctx.user && hasRole(ctx.user, CRM_AUDIENCE_ROLES)) });
