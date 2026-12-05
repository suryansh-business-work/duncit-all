import {
  COLLABORATION_TYPES,
  COMMUNITY_TYPES,
  COMMUNITY_PLATFORMS,
  CREATOR_PLATFORMS,
  CRM_LEAD_ENTITY_TYPES,
  HOST_INTERESTS,
  HOST_LEAD_STATUSES,
  HOST_TYPES,
  LEAD_SOURCES,
  PRIORITIES,
  VENUE_LEAD_STATUSES,
  VENUE_TYPES,
} from '@modules/crm/crm/crm.constants';
import { WA_LEAD_STAGES, WA_NUMBER_STATUSES, type WaLeadStage, type WaNumberStatus } from '@modules/crm/whatsapp/whatsapp.model';
import { NONE_OPTION, type AudienceLeadType, type FieldGroup, type FieldKind, type FieldOption } from './crmAudience.types';

/**
 * Every question a CRM audience can ask of a lead, as data. The filter builder
 * draws itself from this list and the compiler reads the same one, so a field
 * cannot be offered that the server does not answer.
 *
 * `path` is a plain comparison on the stored lead. A field without one is
 * answered by name in crmAudience.conditions.ts. Where a WhatsApp lead keeps a
 * field somewhere else than a CRM lead does is in crmAudience.wa.ts.
 */
export interface FieldDef {
  key: string;
  group: FieldGroup;
  kind: FieldKind;
  path?: string;
  /** Only these lead types have it; absent = all of them. Other types are not narrowed by it. */
  lead_types?: readonly AudienceLeadType[];
  /** A fixed list of values. */
  options?: readonly string[];
  /**
   * A list of values that is not the same for every lead type. A CRM lead type's
   * list is its configured stages (CRM › Leads › Settings › Lead Stages), read
   * when offered; the list here stands for the other types.
   */
  optionsByType?: Readonly<Record<AudienceLeadType, readonly string[]>>;
  /** Values read from the data instead: the stored ones, or a named source. */
  optionsFrom?: 'DISTINCT' | 'STAFF' | 'SUPER_CATEGORIES' | 'CATEGORIES' | 'SUB_CATEGORIES' | 'LOCATION_CITIES' | 'QUALITY_CLASSES' | 'WA_LISTS';
  /** Values are ObjectIds, so they are cast before the comparison. */
  objectId?: boolean;
  /** Can also be asked for "nothing set". */
  nullable?: boolean;
  /** What a lead with nothing stored counts as, wherever else it is read. */
  blank?: string | number;
}

type Types = readonly AudienceLeadType[];

const V: Types = ['VENUE_LEAD'];
const H: Types = ['HOST_LEAD'];
const E: Types = ['ECOMM_LEAD'];
const C: Types = ['CREATOR_LEAD'];
const M: Types = ['COMMUNITY_LEAD'];
const W: Types = ['WA_USER_LEAD'];
/** Everything a WhatsApp lead has no place for: an address, a score, an owner, a category, a logged call. */
const CRM: Types = CRM_LEAD_ENTITY_TYPES;

const flag = (key: string, group: FieldGroup, lead_types?: Types): FieldDef => ({ key, group, kind: 'BOOLEAN', lead_types });
const yesNo = (key: string, group: FieldGroup, lead_types: Types, path = key): FieldDef => ({ key, group, kind: 'BOOLEAN', path, lead_types });
const num = (key: string, group: FieldGroup, lead_types?: Types, path = key, blank?: number): FieldDef => ({ key, group, kind: 'NUMBER', path, lead_types, blank });
const pick = (key: string, group: FieldGroup, options: readonly string[], lead_types?: Types, path = key): FieldDef => ({
  key,
  group,
  kind: 'ENUM',
  path,
  options,
  lead_types,
});
const stored = (key: string, group: FieldGroup, lead_types?: Types, path = key): FieldDef => ({
  key,
  group,
  kind: 'ENUM',
  path,
  optionsFrom: 'DISTINCT',
  lead_types,
});
const text = (key: string, group: FieldGroup, lead_types?: Types, path = key): FieldDef => ({ key, group, kind: 'TEXT', path, lead_types });
const seen = (key: string, group: FieldGroup, lead_types?: Types): FieldDef => ({ key, group, kind: 'ACTIVITY', lead_types });

/** The steps each kind of lead moves through. */
const STATUSES: Readonly<Record<AudienceLeadType, readonly string[]>> = {
  VENUE_LEAD: VENUE_LEAD_STATUSES,
  HOST_LEAD: HOST_LEAD_STATUSES,
  ECOMM_LEAD: HOST_LEAD_STATUSES,
  CREATOR_LEAD: HOST_LEAD_STATUSES,
  COMMUNITY_LEAD: HOST_LEAD_STATUSES,
  WA_USER_LEAD: WA_LEAD_STAGES,
};

/** What a WhatsApp lead stored before these fields existed counts as, as the CRM shows it. */
export const WA_BLANK: { stage: WaLeadStage; number_status: WaNumberStatus } = { stage: 'NEW', number_status: 'UNKNOWN' };

/** Each verdict an address can carry, and the one for an address nobody checked. */
export const EMAIL_QUALITY_OPTIONS = ['VERIFIED', 'RISKY', 'INVALID', 'UNKNOWN', 'DISPOSABLE', 'ROLE', 'NOT_CHECKED'] as const;

export const CRM_AUDIENCE_FIELDS: readonly FieldDef[] = [
  flag('has_email', 'CONTACT', CRM),
  flag('has_mobile', 'CONTACT'),
  flag('has_whatsapp', 'CONTACT'),
  flag('has_instagram', 'CONTACT', CRM),
  flag('has_facebook', 'CONTACT', CRM),
  flag('has_youtube', 'CONTACT', CRM),
  flag('has_linkedin', 'CONTACT', CRM),
  flag('has_website', 'CONTACT', CRM),

  { key: 'email_quality', group: 'EMAIL_QUALITY', kind: 'ENUM', options: EMAIL_QUALITY_OPTIONS, lead_types: CRM },

  flag('email_opted_out', 'CONSENT', CRM),
  flag('whatsapp_opted_out', 'CONSENT'),

  { key: 'lead_status', group: 'PIPELINE', kind: 'ENUM', path: 'lead_status', optionsByType: STATUSES },
  pick('priority', 'PIPELINE', PRIORITIES, CRM),
  pick('lead_source', 'PIPELINE', LEAD_SOURCES),
  { key: 'assigned_to', group: 'PIPELINE', kind: 'ENUM', path: 'assigned_user_id', optionsFrom: 'STAFF', nullable: true, lead_types: CRM },
  stored('tags', 'PIPELINE'),

  stored('city', 'LOCATION'),
  text('area', 'LOCATION'),
  { key: 'near', group: 'LOCATION', kind: 'NEAR', optionsFrom: 'LOCATION_CITIES', lead_types: CRM },

  { key: 'super_category', group: 'CATEGORY', kind: 'ENUM', path: 'super_category_id', optionsFrom: 'SUPER_CATEGORIES', objectId: true, nullable: true, lead_types: CRM },
  { key: 'category', group: 'CATEGORY', kind: 'ENUM', path: 'category_ids', optionsFrom: 'CATEGORIES', objectId: true, lead_types: [...V, ...H, ...E] },
  { key: 'sub_category', group: 'CATEGORY', kind: 'ENUM', path: 'sub_category_ids', optionsFrom: 'SUB_CATEGORIES', objectId: true, lead_types: [...V, ...H, ...E] },

  num('quality_score', 'QUALITY', CRM, 'quality.score'),
  { key: 'quality_classification', group: 'QUALITY', kind: 'ENUM', path: 'quality.classification', optionsFrom: 'QUALITY_CLASSES', lead_types: CRM },
  stored('quality_qualification', 'QUALITY', CRM, 'quality.qualification'),
  stored('quality_verification', 'QUALITY', CRM, 'quality.verification'),

  seen('last_activity', 'ACTIVITY', CRM),
  seen('last_call', 'ACTIVITY', CRM),
  seen('last_email', 'ACTIVITY', CRM),
  seen('last_note', 'ACTIVITY', CRM),
  seen('last_inbound', 'ACTIVITY', CRM),
  { key: 'follow_up', group: 'ACTIVITY', kind: 'FOLLOW_UP', path: 'next_follow_up_date', lead_types: CRM },

  { key: 'created_at', group: 'DATES', kind: 'DATE', path: 'created_at' },
  { key: 'updated_at', group: 'DATES', kind: 'DATE', path: 'updated_at' },

  flag('is_member', 'ACCOUNT'),
  { key: 'member_platform', group: 'ACCOUNT', kind: 'ENUM', options: ['ANDROID', 'IOS', 'WEB'] },
  seen('member_last_active', 'ACCOUNT'),

  seen('campaign_email', 'CAMPAIGNS', CRM),
  seen('campaign_whatsapp', 'CAMPAIGNS'),
  flag('campaign_opened', 'CAMPAIGNS', CRM),
  flag('campaign_clicked', 'CAMPAIGNS', CRM),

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

  { key: 'wa_stage', group: 'WHATSAPP', kind: 'ENUM', path: 'stage', options: WA_LEAD_STAGES, blank: WA_BLANK.stage, lead_types: W },
  { key: 'wa_number_status', group: 'WHATSAPP', kind: 'ENUM', path: 'number_status', options: WA_NUMBER_STATUSES, blank: WA_BLANK.number_status, lead_types: W },
  stored('wa_user_type', 'WHATSAPP', W, 'user_type'),
  stored('wa_language', 'WHATSAPP', W, 'language'),
  stored('wa_country', 'WHATSAPP', W, 'country'),
  stored('wa_state', 'WHATSAPP', W, 'state'),
  stored('wa_tags', 'WHATSAPP', W, 'tags'),
  stored('wa_ai_tags', 'WHATSAPP', W, 'ai_tags'),
  stored('wa_source_group', 'WHATSAPP', W, 'source_groups.name'),
  stored('wa_source_community', 'WHATSAPP', W, 'source_communities.name'),
  { key: 'wa_list', group: 'WHATSAPP', kind: 'ENUM', optionsFrom: 'WA_LISTS', objectId: true, lead_types: W },
  yesNo('wa_is_business', 'WHATSAPP', W, 'is_business'),
  yesNo('wa_is_my_contact', 'WHATSAPP', W, 'is_my_contact'),
  yesNo('wa_is_group_admin', 'WHATSAPP', W, 'is_group_admin'),
  yesNo('wa_has_replied', 'WHATSAPP', W, 'has_replied'),
  yesNo('wa_do_not_campaign', 'WHATSAPP', W, 'do_not_campaign'),
  flag('wa_opted_out', 'WHATSAPP', W),
  flag('wa_is_duncit_user', 'WHATSAPP', W),
  num('wa_messages_sent', 'WHATSAPP', W, 'messages_sent', 0),
  num('wa_messages_received', 'WHATSAPP', W, 'messages_received', 0),
  num('wa_group_messages', 'WHATSAPP', W, 'group_messages', 0),
  seen('wa_last_message', 'WHATSAPP', W),
  seen('wa_last_sent', 'WHATSAPP', W),
  seen('wa_last_received', 'WHATSAPP', W),
  { key: 'wa_imported', group: 'WHATSAPP', kind: 'DATE', path: 'imported_at', lead_types: W },
  num('wa_ai_confidence', 'WHATSAPP', W, 'ai_confidence', 0),
];

/** A custom field's key carries this, so it can never collide with a built-in one. */
export const CUSTOM_PREFIX = 'custom:';

export const noneOption = (): FieldOption => ({ value: NONE_OPTION, label: NONE_OPTION });
