import type { FoundContact } from '../found-contacts/types';

/** The lead types a CRM audience draws from, as the API names them. */
export const LEAD_TYPES = ['VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'ECOMM_LEAD', 'WA_USER_LEAD'] as const;
export type LeadType = (typeof LEAD_TYPES)[number];

export type RuleMatch = 'ALL' | 'ANY';
export type FieldKind = 'BOOLEAN' | 'ENUM' | 'TEXT' | 'NUMBER' | 'DATE' | 'ACTIVITY' | 'FOLLOW_UP' | 'NEAR';

export interface FieldOption {
  value: string;
  label: string;
  /** The lead types that can have it; none named means every one of the field's. */
  lead_types?: LeadType[] | null;
}

/** One thing a CRM audience can be filtered by, as the server describes it. */
export interface CrmAudienceField {
  key: string;
  group: string;
  kind: FieldKind;
  ops: string[];
  lead_types: LeadType[];
  /** Only for a custom CRM field: its own label. */
  label: string;
  options: FieldOption[];
}

export interface CrmAudienceCounts {
  total: number;
  by_type: { lead_type: LeadType; count: number }[];
  with_email: number;
  with_whatsapp: number;
  unique_emails: number;
}

/** One lead, with its email and number masked unless the viewer may read the CRM. */
export interface CrmAudienceLead {
  id: string;
  lead_type: LeadType;
  name: string;
  city: string;
  area: string;
  lead_status: string;
  priority: string;
  lead_source: string;
  assigned_to: string;
  quality_score: number | null;
  email: string;
  phone: string;
  last_activity_at: string | null;
  created_at: string | null;
  /** Only on the members of a saved list. */
  found_contacts?: FoundContact[] | null;
}
