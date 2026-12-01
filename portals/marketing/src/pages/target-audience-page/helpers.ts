import type { Translator } from '@duncit/app-settings';
import type { LocationDoc } from '@duncit/location';
import type { AudienceMode } from '../audiences-page/mode';
import type { AudienceContactMap, FoundContact } from '../found-contacts/types';

/** One targetable person, as `audienceTable` returns them. */
export interface AudienceRow {
  id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  age?: number | null;
  city?: string | null;
  state?: string | null;
  zone?: string | null;
  pincode?: string | null;
  country?: string | null;
  locale?: string | null;
  status?: string | null;
  roles: string[];
  email_verified: boolean;
  phone_verified: boolean;
  whatsapp_reachable: boolean;
  push_platforms: string[];
  last_login_provider?: string | null;
  last_login_at?: string | null;
  created_at?: string | null;
  /** Only on the members of a saved list. */
  found_contacts?: FoundContact[] | null;
}

/** One saved criterion, as stored on a list. */
export interface AudienceListFilterRow {
  field: string;
  op: string;
  value?: string | null;
  values: string[];
}

/** One group of a CRM list's filters, as stored. */
export interface StoredRuleGroup {
  match: 'ALL' | 'ANY';
  rules: { field: string; op: string; value?: string | null; values: string[] }[];
}

/** A saved audience list. member_count is recomputed by the server every time it
 * is read — on a LIVE list the criteria plus anyone added by hand, minus anyone
 * removed by hand; on a FIXED or GROWING one, whoever it stores. */
export interface AudienceListRow {
  id: string;
  kind: 'IN_APP' | 'CRM';
  mode: AudienceMode;
  /** CRM only. */
  lead_types: string[];
  members_synced_at?: string | null;
  /** CRM only, and only where one list is read. */
  crm_match?: 'ALL' | 'ANY';
  crm_groups?: StoredRuleGroup[];
  name: string;
  description: string;
  owner: string;
  owner_user_id?: string | null;
  search: string;
  /** How many people were added to the list by hand. */
  manual_member_count: number;
  /** How many people were taken out of the list by hand. */
  excluded_member_count: number;
  member_count: number;
  /** Only on the lists page. */
  contact_map?: Pick<AudienceContactMap, 'people' | 'new_people'>;
  filters: AudienceListFilterRow[];
  created_at?: string | null;
}

export interface Option {
  value: string;
  label: string;
}

/** Filter dropdowns whose values are a fixed part of the data model. Anything
 * that varies with the data (roles, interests, locations) is fetched. */
export const STATUS_OPTIONS: Option[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

export const PROVIDER_OPTIONS: Option[] = [
  { value: 'EMAIL', label: 'Email' },
  { value: 'GOOGLE', label: 'Google' },
];

/**
 * Push reachability, not device ownership. A row exists only while somebody has
 * granted push and stayed signed in, so this answers "can I push to them right
 * now", which is the question a campaign actually asks.
 */
export const PUSH_OPTIONS: Option[] = [
  { value: 'ANY', label: 'Any platform' },
  { value: 'ANDROID', label: 'Android' },
  { value: 'IOS', label: 'iOS' },
  { value: 'WEB', label: 'Web' },
  { value: 'NONE', label: 'Not reachable' },
];

/** Every platform an account was ever used on, whether or not it still takes a push. */
export const platformOptions = (t: Translator['t']): Option[] => [
  { value: 'ANDROID', label: t('marketing.crmAudience.platform.android') },
  { value: 'IOS', label: t('marketing.crmAudience.platform.ios') },
  { value: 'WEB', label: t('marketing.crmAudience.platform.web') },
];

export const genderOptions = (t: Translator['t']): Option[] => [
  { value: 'FEMALE', label: t('marketing.targetAudience.genderFemale') },
  { value: 'MALE', label: t('marketing.targetAudience.genderMale') },
  { value: 'OTHER', label: t('marketing.targetAudience.genderOther') },
];

export const VISIBILITY_OPTIONS: Option[] = [
  { value: 'PUBLIC', label: 'Public' },
  { value: 'PRIVATE', label: 'Private' },
];

const byLabel = (a: Option, b: Option) => a.label.localeCompare(b.label);

const distinct = (values: (string | null | undefined)[]): Option[] => {
  const seen = new Set<string>();
  for (const value of values) {
    if (value) seen.add(value);
  }
  return [...seen].map((value) => ({ value, label: value })).sort(byLabel);
};

/**
 * Location dropdowns from the admin-managed Location tree. The user document
 * stores the country/state/city/zone as NAMES, so the option values are names
 * too — matching on ids here would filter on something nobody stores.
 */
export function locationOptions(locations: LocationDoc[]) {
  return {
    country: distinct(locations.map((l) => l.country)),
    state: distinct(locations.map((l) => l.state)),
    city: distinct(locations.map((l) => l.city)),
    zone: distinct(locations.flatMap((l) => (l.location_zones ?? []).map((z) => z.zone_name))),
  };
}

export const toOptions = (values: string[]): Option[] =>
  values.map((value) => ({ value, label: value }));
