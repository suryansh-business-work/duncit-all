import type { CrmLeadEntityType, CrmOptionGroup } from '../api/crm.types';

type StatusListField = 'venue_lead_statuses' | 'host_lead_statuses' | 'ecomm_lead_statuses' | 'creator_lead_statuses' | 'community_lead_statuses';

/** Where crmLeadConfig keeps each lead kind's stage names (CRM › Leads › Settings › Lead Stages). */
export const LEAD_STATUSES_FIELD: Record<CrmLeadEntityType, StatusListField> = {
  VENUE_LEAD: 'venue_lead_statuses',
  HOST_LEAD: 'host_lead_statuses',
  ECOMM_LEAD: 'ecomm_lead_statuses',
  CREATOR_LEAD: 'creator_lead_statuses',
  COMMUNITY_LEAD: 'community_lead_statuses',
};

/** A lead kind's stage names in funnel order; empty while the config loads. */
export const leadStatusesOf = (config: CrmOptionGroup, entity: CrmLeadEntityType): string[] => config[LEAD_STATUSES_FIELD[entity]] ?? [];

/** Every lead kind, in the order the Leads menu lists them. */
export const LEAD_KINDS: readonly CrmLeadEntityType[] = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'];

/** Each lead kind's name as copy ("Venue lead"). */
export const LEAD_KIND_LABEL_KEY: Record<CrmLeadEntityType, string> = {
  VENUE_LEAD: 'crm.calendar.venueLead',
  HOST_LEAD: 'crm.calendar.hostLead',
  ECOMM_LEAD: 'crm.calendar.ecommLead',
  CREATOR_LEAD: 'crm.calendar.creatorLead',
  COMMUNITY_LEAD: 'crm.calendar.communityLead',
};

/** Each lead kind's list route; a lead's detail page is `${path}/${id}/view`. */
export const LEAD_PATH: Record<CrmLeadEntityType, string> = {
  VENUE_LEAD: '/venue-leads',
  HOST_LEAD: '/host-leads',
  ECOMM_LEAD: '/ecomm-leads',
  CREATOR_LEAD: '/creator-leads',
  COMMUNITY_LEAD: '/community-leads',
};

export const leadDetailPath = (entity: CrmLeadEntityType, id: string): string => `${LEAD_PATH[entity]}/${id}/view`;
