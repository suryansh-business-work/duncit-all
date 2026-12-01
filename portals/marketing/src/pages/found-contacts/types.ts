/** What the contact mapping can find, what it matches on and where, as the API names them. */
export const FOUND_KINDS = ['EMAIL', 'NUMBER', 'INSTAGRAM', 'ACCOUNT'] as const;
export type FoundKind = (typeof FOUND_KINDS)[number];

export const FOUND_VIA = ['NUMBER', 'EMAIL', 'INSTAGRAM'] as const;
export type FoundVia = (typeof FOUND_VIA)[number];

export const FOUND_SOURCES = [
  'USER',
  'VENUE_LEAD',
  'HOST_LEAD',
  'ECOMM_LEAD',
  'CREATOR_LEAD',
  'COMMUNITY_LEAD',
  'MARKETING_LEAD',
  'INSTAGRAM_LEAD',
  'INSTAGRAM_CHAT',
  'HOST',
  'VENUE',
] as const;
export type FoundSource = (typeof FOUND_SOURCES)[number];

/** One contact a person lacked, found in another record. Addresses and numbers are masked unless the viewer may read the CRM. */
export interface FoundContact {
  id: string;
  name: string;
  found: FoundKind;
  value: string;
  via: FoundVia;
  source: FoundSource;
  source_name: string;
  found_at: string;
}

export interface AudienceContactMap {
  list_id: string;
  checked_at: string | null;
  people: number;
  new_people: number;
  found: { found: FoundKind; count: number }[];
  sources: { source: FoundSource; count: number }[];
}
