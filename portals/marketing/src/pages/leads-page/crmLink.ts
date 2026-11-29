import { urlConfigs } from '../../config/url-configs';
import type { CrmLeadType } from './queries';

/** The CRM portal's detail page for each lead type (portals/crm App.tsx). */
const CRM_PATH: Record<CrmLeadType, string> = {
  VENUE_LEAD: 'venue-leads',
  HOST_LEAD: 'host-leads',
  ECOMM_LEAD: 'ecomm-leads',
  CREATOR_LEAD: 'creator-leads',
  COMMUNITY_LEAD: 'community-leads',
};

/** Where a CRM lead lives: its record on the CRM portal this build pairs with. */
export const crmLeadUrl = (type: CrmLeadType, id: string): string =>
  `${urlConfigs.crmUrl}/${CRM_PATH[type]}/${encodeURIComponent(id)}/view`;
