import {
  COLLABORATION_TYPES,
  COMMUNITY_TYPES,
  COMMUNITY_PLATFORMS,
  CREATOR_PLATFORMS,
  HOST_INTERESTS,
  HOST_LEAD_STATUSES,
  HOST_TYPES,
  LEAD_SOURCES,
  PRIORITIES,
  VENUE_LEAD_STATUSES,
  VENUE_TYPES,
  type CrmLeadEntityType,
} from '@modules/crm/crm/crm.constants';
import { NONE_OPTION, type FieldGroup, type FieldKind, type FieldOption } from './crmAudience.types';

/**
 * Every question a CRM audience can ask of a lead, as data. The filter builder
 * draws itself from this list and the compiler reads the same one, so a field
 * cannot be offered that the server does not answer.
 *
 * `path` is a plain comparison on the stored lead. A field without one is
 * answered by name in crmAudience.conditions.ts.
 */
export interface FieldDef {
  key: string;
  group: FieldGroup;
  kind: FieldKind;
  path?: string;
  /** Only these lead types have it; absent = all five. Other types are not narrowed by it. */
  lead_types?: readonly CrmLeadEntityType[];
  /** A fixed list of values. */
  options?: readonly string[];
  /** Values read from the data instead: the stored ones, or a named source. */
  optionsFrom?: 'DISTINCT' | 'STAFF' | 'SUPER_CATEGORIES' | 'CATEGORIES' | 'SUB_CATEGORIES' | 'LOCATION_CITIES' | 'QUALITY_CLASSES';
  /** Values are ObjectIds, so they are cast before the comparison. */
  objectId?: boolean;
  /** Can also be asked for "nothing set". */
  nullable?: boolean;
}

const V: readonly CrmLeadEntityType[] = ['VENUE_LEAD'];
const H: readonly CrmLeadEntityType[] = ['HOST_LEAD'];
const E: readonly CrmLeadEntityType[] = ['ECOMM_LEAD'];
const C: readonly CrmLeadEntityType[] = ['CREATOR_LEAD'];
const M: readonly CrmLeadEntityType[] = ['COMMUNITY_LEAD'];

const flag = (key: string, group: FieldGroup): FieldDef => ({ key, group, kind: 'BOOLEAN' });
const yesNo = (key: string, group: FieldGroup, lead_types: readonly CrmLeadEntityType[]): FieldDef => ({ key, group, kind: 'BOOLEAN', path: key, lead_types });
const num = (key: string, group: FieldGroup, lead_types?: readonly CrmLeadEntityType[], path = key): FieldDef => ({ key, group, kind: 'NUMBER', path, lead_types });
const pick = (key: string, group: FieldGroup, options: readonly string[], lead_types?: readonly CrmLeadEntityType[], path = key): FieldDef => ({
  key,
  group,
  kind: 'ENUM',
  path,
  options,
  lead_types,
});
const stored = (key: string, group: FieldGroup, lead_types?: readonly CrmLeadEntityType[], path = key): FieldDef => ({
  key,
  group,
  kind: 'ENUM',
  path,
  optionsFrom: 'DISTINCT',
  lead_types,
});
const text = (key: string, group: FieldGroup, lead_types?: readonly CrmLeadEntityType[], path = key): FieldDef => ({ key, group, kind: 'TEXT', path, lead_types });
const seen = (key: string, group: FieldGroup): FieldDef => ({ key, group, kind: 'ACTIVITY' });

const STATUSES = [...new Set([...VENUE_LEAD_STATUSES, ...HOST_LEAD_STATUSES])];

/** Each verdict an address can carry, and the one for an address nobody checked. */
export const EMAIL_QUALITY_OPTIONS = ['VERIFIED', 'RISKY', 'INVALID', 'UNKNOWN', 'DISPOSABLE', 'ROLE', 'NOT_CHECKED'] as const;

export const CRM_AUDIENCE_FIELDS: readonly FieldDef[] = [
  flag('has_email', 'CONTACT'),
  flag('has_mobile', 'CONTACT'),
  flag('has_whatsapp', 'CONTACT'),
  flag('has_instagram', 'CONTACT'),
  flag('has_facebook', 'CONTACT'),
  flag('has_youtube', 'CONTACT'),
  flag('has_linkedin', 'CONTACT'),
  flag('has_website', 'CONTACT'),

  { key: 'email_quality', group: 'EMAIL_QUALITY', kind: 'ENUM', options: EMAIL_QUALITY_OPTIONS },

  flag('email_opted_out', 'CONSENT'),
  flag('whatsapp_opted_out', 'CONSENT'),

  pick('lead_status', 'PIPELINE', STATUSES),
  pick('priority', 'PIPELINE', PRIORITIES),
  pick('lead_source', 'PIPELINE', LEAD_SOURCES),
  { key: 'assigned_to', group: 'PIPELINE', kind: 'ENUM', path: 'assigned_user_id', optionsFrom: 'STAFF', nullable: true },
  stored('tags', 'PIPELINE'),

  stored('city', 'LOCATION'),
  text('area', 'LOCATION'),
  { key: 'near', group: 'LOCATION', kind: 'NEAR', optionsFrom: 'LOCATION_CITIES' },

  { key: 'super_category', group: 'CATEGORY', kind: 'ENUM', path: 'super_category_id', optionsFrom: 'SUPER_CATEGORIES', objectId: true, nullable: true },
  { key: 'category', group: 'CATEGORY', kind: 'ENUM', path: 'category_ids', optionsFrom: 'CATEGORIES', objectId: true, lead_types: [...V, ...H, ...E] },
  { key: 'sub_category', group: 'CATEGORY', kind: 'ENUM', path: 'sub_category_ids', optionsFrom: 'SUB_CATEGORIES', objectId: true, lead_types: [...V, ...H, ...E] },

  num('quality_score', 'QUALITY', undefined, 'quality.score'),
  { key: 'quality_classification', group: 'QUALITY', kind: 'ENUM', path: 'quality.classification', optionsFrom: 'QUALITY_CLASSES' },
  stored('quality_qualification', 'QUALITY', undefined, 'quality.qualification'),
  stored('quality_verification', 'QUALITY', undefined, 'quality.verification'),

  seen('last_activity', 'ACTIVITY'),
  seen('last_call', 'ACTIVITY'),
  seen('last_email', 'ACTIVITY'),
  seen('last_note', 'ACTIVITY'),
  seen('last_inbound', 'ACTIVITY'),
  { key: 'follow_up', group: 'ACTIVITY', kind: 'FOLLOW_UP', path: 'next_follow_up_date' },

  { key: 'created_at', group: 'DATES', kind: 'DATE', path: 'created_at' },
  { key: 'updated_at', group: 'DATES', kind: 'DATE', path: 'updated_at' },

  flag('is_member', 'ACCOUNT'),
  { key: 'member_platform', group: 'ACCOUNT', kind: 'ENUM', options: ['ANDROID', 'IOS', 'WEB'] },
  seen('member_last_active', 'ACCOUNT'),

  seen('campaign_email', 'CAMPAIGNS'),
  seen('campaign_whatsapp', 'CAMPAIGNS'),
  flag('campaign_opened', 'CAMPAIGNS'),
  flag('campaign_clicked', 'CAMPAIGNS'),

  flag('is_duplicate', 'CLEANUP'),

  pick('venue_types', 'VENUE', VENUE_TYPES, V),
  num('capacity_min', 'VENUE', V),
  num('capacity_max', 'VENUE', V),
  stored('space_type', 'VENUE', V),
  stored('amenities', 'VENUE', V),
  stored('event_suitability', 'VENUE', V),
  stored('pricing_models', 'VENUE', V),
  num('expected_charges', 'VENUE', V),

  pick('host_type', 'HOST', HOST_TYPES, H),
  pick('host_interests', 'HOST', HOST_INTERESTS, H, 'interests'),
  num('community_size', 'HOST', H),
  num('past_attendees', 'HOST', H),
  yesNo('need_venue', 'HOST', H),
  yesNo('need_vendor', 'HOST', H),
  yesNo('previous_events_hosted', 'HOST', H),

  pick('primary_platform', 'CREATOR', CREATOR_PLATFORMS, C),
  stored('niches', 'CREATOR', C),
  num('followers_count', 'CREATOR', C),
  num('engagement_rate', 'CREATOR', C),
  pick('collaboration_types', 'CREATOR', COLLABORATION_TYPES, C),

  pick('community_type', 'COMMUNITY', COMMUNITY_TYPES, M),
  pick('community_platform', 'COMMUNITY', COMMUNITY_PLATFORMS, M, 'platform'),
  num('member_count', 'COMMUNITY', M),
  stored('meetup_frequency', 'COMMUNITY', M),

  stored('business_type', 'ECOMM', E),
  stored('product_categories', 'ECOMM', E),
  stored('monthly_orders', 'ECOMM', E),
  stored('price_range', 'ECOMM', E),
  yesNo('gst_applicable', 'ECOMM', E),
];

/** A custom field's key carries this, so it can never collide with a built-in one. */
export const CUSTOM_PREFIX = 'custom:';

export const noneOption = (): FieldOption => ({ value: NONE_OPTION, label: NONE_OPTION });
