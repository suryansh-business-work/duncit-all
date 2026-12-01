import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { oneOf } from '@utils/one-of';

/**
 * Every kind of lead an audience can hold: the CRM's five, and the WhatsApp
 * leads of CRM › User Leads. A list of its own, because a WhatsApp lead has no
 * quality score, no assignee and no page among the CRM's leads.
 */
export const AUDIENCE_LEAD_TYPES = [...CRM_LEAD_ENTITY_TYPES, 'WA_USER_LEAD'] as const;
export type AudienceLeadType = (typeof AUDIENCE_LEAD_TYPES)[number];
export const isLeadType = oneOf(AUDIENCE_LEAD_TYPES);

/** Who a saved list holds: Duncit accounts, or leads worked in the CRM. */
export const AUDIENCE_KINDS = ['IN_APP', 'CRM'] as const;
export type AudienceKind = (typeof AUDIENCE_KINDS)[number];

/**
 * How a list's membership moves after it is saved.
 *  - LIVE    the filters re-run on every read: matches join, non-matches leave.
 *  - FIXED   whoever matched when it was saved, for good: nobody joins or leaves.
 *  - GROWING new matches join and nobody ever leaves.
 */
export const AUDIENCE_MODES = ['LIVE', 'FIXED', 'GROWING'] as const;
export type AudienceMode = (typeof AUDIENCE_MODES)[number];

export const RULE_MATCHES = ['ALL', 'ANY'] as const;
export type RuleMatch = (typeof RULE_MATCHES)[number];

export const FIELD_KINDS = ['BOOLEAN', 'ENUM', 'TEXT', 'NUMBER', 'DATE', 'ACTIVITY', 'FOLLOW_UP', 'NEAR'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** What each kind of field can be asked. */
export const OPS_BY_KIND: Readonly<Record<FieldKind, readonly string[]>> = {
  BOOLEAN: ['is_true', 'is_false'],
  ENUM: ['in', 'not_in'],
  TEXT: ['contains', 'not_contains', 'set', 'not_set'],
  NUMBER: ['between', 'gte', 'lte', 'set', 'not_set'],
  DATE: ['between', 'last_days', 'not_last_days', 'set', 'not_set'],
  ACTIVITY: ['last_days', 'not_last_days', 'ever', 'never'],
  FOLLOW_UP: ['overdue', 'today', 'next_days', 'between', 'set', 'not_set'],
  NEAR: ['near'],
};

/** The sections the filter builder shows its fields under, in order. */
export const FIELD_GROUPS = [
  'CONTACT',
  'EMAIL_QUALITY',
  'CONSENT',
  'PIPELINE',
  'LOCATION',
  'CATEGORY',
  'QUALITY',
  'ACTIVITY',
  'DATES',
  'ACCOUNT',
  'CAMPAIGNS',
  'CLEANUP',
  'VENUE',
  'HOST',
  'CREATOR',
  'COMMUNITY',
  'ECOMM',
  'WHATSAPP',
  'CUSTOM',
] as const;
export type FieldGroup = (typeof FIELD_GROUPS)[number];

export interface CrmAudienceRule {
  field: string;
  op: string;
  value?: string | null;
  values?: string[] | null;
}

export interface CrmAudienceGroup {
  match: RuleMatch;
  rules: CrmAudienceRule[];
}

/** Everything that decides who a CRM list holds. */
export interface CrmAudienceDefinition {
  lead_types: AudienceLeadType[];
  /** Free text a lead's name or place has to carry as well; '' asks for nothing. */
  search: string;
  match: RuleMatch;
  groups: CrmAudienceGroup[];
}

export interface FieldOption {
  value: string;
  label: string;
}

/** A Mongo filter fragment. */
export type Filter = Record<string, unknown>;

/** How big one definition may be. */
export const LIMITS = { groups: 10, rules: 20, values: 200, text: 200, days: 3650 } as const;

/** The option that means "nothing is set" on a field that can be empty. */
export const NONE_OPTION = '__none__';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The moment N days before now. */
export const daysAgo = (days: number, now = Date.now()): Date => new Date(now - days * DAY_MS);
export const daysAhead = (days: number, from: Date): Date => new Date(from.getTime() + days * DAY_MS);

/** Matches nothing, and everything. */
export const NOTHING: Filter = { _id: { $in: [] } };
export const EVERYTHING: Filter = {};
export const not = (filter: Filter): Filter => ({ $nor: [filter] });
export const anyOf = (filters: readonly Filter[]): Filter => (filters.length === 1 ? filters[0] : { $or: [...filters] });
export const allOf = (filters: readonly Filter[]): Filter => (filters.length === 1 ? filters[0] : { $and: [...filters] });

/** A stored text that holds something. */
export const FILLED = { $nin: ['', null] };
/** A stored date, whenever it was. */
export const DATED = { $ne: null };
