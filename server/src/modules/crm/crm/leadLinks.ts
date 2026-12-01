import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import type { CrmLeadEntityType } from './crm.constants';

/** Each lead kind's list in the CRM portal; a lead's own page is `<list>/<id>/view`. */
export const LEAD_PATHS: Record<CrmLeadEntityType, string> = {
  VENUE_LEAD: 'venue-leads',
  HOST_LEAD: 'host-leads',
  ECOMM_LEAD: 'ecomm-leads',
  CREATOR_LEAD: 'creator-leads',
  COMMUNITY_LEAD: 'community-leads',
};

/** The lead's page on this environment's CRM portal (staging gets the staging host). */
export const leadPageUrl = (type: CrmLeadEntityType, id: string): string | null => consoleUrl('crm', `/${LEAD_PATHS[type]}/${id}/view`);
