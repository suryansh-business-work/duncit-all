import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import {
  buildTableFilter,
  combineFilters,
  escapedSearchRegex,
  type TableEntityConfig,
  type TableFilterInput,
} from '@utils/table-query';
import { WaUserLeadModel } from './whatsapp.model';
import { WaLeadListModel } from './whatsapp.model.ops';

/**
 * Filtering for the WhatsApp contacts and leads: the column filters of the tables, and the advanced
 * filter (rules joined by AND or OR, one level of groups). Every field is allowlisted here, so a
 * client can never name a path of its own.
 */
const KEY = 'default';
export const FILTER_LIMITS = { rules: 20, groups: 5, values: 100, text: 200 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

type FieldKind = 'text' | 'number' | 'date' | 'boolean' | 'list';

interface LeadField {
  path: string;
  kind: FieldKind;
}

const text = (path: string): LeadField => ({ path, kind: 'text' });
const num = (path: string): LeadField => ({ path, kind: 'number' });
const date = (path: string): LeadField => ({ path, kind: 'date' });
const bool = (path: string): LeadField => ({ path, kind: 'boolean' });
const list = (path: string): LeadField => ({ path, kind: 'list' });

/** Lead fields a filter may name. `packages/utils/src/crm-wa-filters.ts` lists the same keys for the clients. */
export const LEAD_FILTER_FIELDS: Readonly<Record<string, LeadField>> = {
  name: text('name'),
  push_name: text('push_name'),
  phone: text('phone'),
  country: text('country'),
  city: text('city'),
  area: text('area'),
  state: text('state'),
  user_type: text('user_type'),
  language: text('language'),
  stage: text('stage'),
  number_status: text('number_status'),
  source_account: text('source_account'),
  notes: text('notes'),
  ai_summary: text('ai_summary'),
  last_message_text: text('last_message_text'),
  tags: list('tags'),
  ai_tags: list('ai_tags'),
  source_groups: list('source_groups.name'),
  source_group_jids: list('source_groups.jid'),
  source_communities: list('source_communities.name'),
  is_business: bool('is_business'),
  is_my_contact: bool('is_my_contact'),
  is_group_admin: bool('is_group_admin'),
  is_duncit_user: bool('is_duncit_user'),
  do_not_campaign: bool('do_not_campaign'),
  has_replied: bool('has_replied'),
  messages_sent: num('messages_sent'),
  messages_received: num('messages_received'),
  group_messages: num('group_messages'),
  ai_confidence: num('ai_confidence'),
  imported_at: date('imported_at'),
  last_sent_at: date('last_sent_at'),
  last_received_at: date('last_received_at'),
  last_message_at: date('last_message_at'),
  opted_out_at: date('opted_out_at'),
  ai_tagged_at: date('ai_tagged_at'),
};

export interface WaFilterRule {
  field: string;
  op: string;
  value?: string | null;
  values?: string[] | null;
}
export interface WaFilterGroup {
  match: string;
  rules: WaFilterRule[];
}
export interface WaLeadFilter extends WaFilterGroup {
  groups?: WaFilterGroup[] | null;
}

const badFilter = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

type Condition = Record<string, unknown>;

/** Every part of a filter, on top of `base`. */
const together = (parts: Condition[], base: Condition): Condition => parts.reduce((all, part) => combineFilters(all, part), base);
const EMPTY_VALUES = [null, '', []] as const;
/** One exact, case-insensitive match: "lucknow" finds "Lucknow". */
const exactly = (value: string): RegExp => new RegExp(`^${escapedSearchRegex(value).source}$`, 'i');

function emptiness(field: LeadField, op: string): Condition | null {
  if (op === 'is_empty') return { [field.path]: { $in: [...EMPTY_VALUES] } };
  if (op === 'is_not_empty') return { [field.path]: { $nin: [...EMPTY_VALUES], $exists: true } };
  return null;
}

function booleanCondition(field: LeadField, rule: WaFilterRule): Condition {
  if (rule.op === 'is_true') return { [field.path]: true };
  // A lead stored before the flag existed has no value, which means "no".
  if (rule.op === 'is_false') return { [field.path]: { $ne: true } };
  throw badFilter(`${rule.field} can only be yes or no.`);
}

const valueOf = (rule: WaFilterRule): string => {
  const value = (rule.value ?? '').trim();
  if (!value) throw badFilter(`Enter a value for ${rule.field}.`);
  if (value.length > FILTER_LIMITS.text) throw badFilter(`The value for ${rule.field} is too long.`);
  return value;
};

const valuesOf = (rule: WaFilterRule): string[] => {
  const values = (rule.values ?? []).map((v) => v.trim()).filter(Boolean);
  if (values.length === 0) throw badFilter(`Choose at least one value for ${rule.field}.`);
  return values.slice(0, FILTER_LIMITS.values);
};

function textCondition(field: LeadField, rule: WaFilterRule): Condition {
  switch (rule.op) {
    case 'eq':
      return { [field.path]: exactly(valueOf(rule)) };
    case 'ne':
      return { [field.path]: { $not: exactly(valueOf(rule)) } };
    case 'contains':
      return { [field.path]: escapedSearchRegex(valueOf(rule)) };
    case 'not_contains':
      return { [field.path]: { $not: escapedSearchRegex(valueOf(rule)) } };
    case 'in':
      return { [field.path]: { $in: valuesOf(rule).map(exactly) } };
    case 'not_in':
      return { [field.path]: { $nin: valuesOf(rule).map(exactly) } };
    default:
      throw badFilter(`${rule.op} does not work on ${rule.field}.`);
  }
}

/** The moments a date or number rule compares with. */
function compareOperand(field: LeadField, raw: string, rule: WaFilterRule): number | Date {
  if (field.kind === 'number') {
    const n = Number(raw);
    if (Number.isNaN(n)) throw badFilter(`${rule.field} needs a number.`);
    return n;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw badFilter(`${rule.field} needs a date.`);
  return d;
}

function daysCondition(field: LeadField, rule: WaFilterRule): Condition | null {
  if (rule.op !== 'last_days' && rule.op !== 'older_days') return null;
  if (field.kind !== 'date') throw badFilter(`${rule.op} only works on dates.`);
  const days = Number(valueOf(rule));
  if (Number.isNaN(days) || days <= 0) throw badFilter('Enter how many days.');
  const edge = new Date(Date.now() - days * DAY_MS);
  return { [field.path]: rule.op === 'last_days' ? { $gte: edge } : { $lt: edge, $ne: null } };
}

function rangeCondition(field: LeadField, rule: WaFilterRule): Condition {
  const days = daysCondition(field, rule);
  if (days) return days;
  if (rule.op === 'between') {
    const [from, to] = valuesOf(rule);
    if (!to) throw badFilter(`${rule.field} needs two values.`);
    return { [field.path]: { $gte: compareOperand(field, from, rule), $lte: compareOperand(field, to, rule) } };
  }
  const operand = compareOperand(field, valueOf(rule), rule);
  if (rule.op === 'gte') return { [field.path]: { $gte: operand } };
  if (rule.op === 'lte') return { [field.path]: { $lte: operand, $ne: null } };
  if (rule.op === 'eq') return { [field.path]: operand };
  if (rule.op === 'ne') return { [field.path]: { $ne: operand } };
  throw badFilter(`${rule.op} does not work on ${rule.field}.`);
}

function ruleCondition(rule: WaFilterRule): Condition {
  if (!Object.hasOwn(LEAD_FILTER_FIELDS, rule.field)) throw badFilter(`${rule.field} is not a field you can filter by.`);
  const field = LEAD_FILTER_FIELDS[rule.field];
  if (field.kind === 'boolean') return booleanCondition(field, rule);
  const empty = emptiness(field, rule.op);
  if (empty) return empty;
  return field.kind === 'text' || field.kind === 'list' ? textCondition(field, rule) : rangeCondition(field, rule);
}

function joinConditions(match: string, conditions: Condition[]): Condition {
  if (conditions.length === 0) return {};
  if (conditions.length === 1) return conditions[0];
  return { [match === 'ANY' ? '$or' : '$and']: conditions };
}

/** The Mongo filter of an advanced filter; an empty one when it has no rules. */
export function compileLeadFilter(filter: WaLeadFilter | null | undefined): Condition {
  if (!filter) return {};
  const groups = filter.groups ?? [];
  const ruleCount = filter.rules.length + groups.reduce((sum, group) => sum + group.rules.length, 0);
  if (ruleCount > FILTER_LIMITS.rules) throw badFilter(`A filter takes up to ${FILTER_LIMITS.rules} rules.`);
  if (groups.length > FILTER_LIMITS.groups) throw badFilter(`A filter takes up to ${FILTER_LIMITS.groups} groups.`);
  const conditions = filter.rules.map(ruleCondition);
  for (const group of groups) {
    const joined = joinConditions(group.match, group.rules.map(ruleCondition));
    if (Object.keys(joined).length > 0) conditions.push(joined);
  }
  return joinConditions(filter.match, conditions);
}

/** Column filters and sorting of the leads table. */
export const LEAD_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: {
    name: 'name',
    phone: 'phone',
    source_communities: 'source_communities.name',
    source_groups: 'source_groups.name',
    imported_at: 'imported_at',
    city: 'city',
    area: 'area',
    country: 'country',
    user_type: 'user_type',
    stage: 'stage',
    messages_sent: 'messages_sent',
    messages_received: 'messages_received',
    group_messages: 'group_messages',
    last_message_at: 'last_message_at',
    last_sent_at: 'last_sent_at',
    last_received_at: 'last_received_at',
    ai_confidence: 'ai_confidence',
    is_duncit_user: 'is_duncit_user',
    do_not_campaign: 'do_not_campaign',
  },
  filterFields: {
    name: { paths: ['name', 'push_name'], type: 'string' },
    phone: { type: 'string' },
    source_communities: { path: 'source_communities.name', type: 'string' },
    source_groups: { path: 'source_groups.name', type: 'string' },
    imported_at: { type: 'date' },
    city: { type: 'string' },
    area: { type: 'string' },
    country: { type: 'enum' },
    user_type: { type: 'string' },
    stage: { type: 'enum' },
    tags: { paths: ['tags', 'ai_tags'], type: 'string' },
    number_status: { type: 'enum' },
    is_duncit_user: { type: 'boolean' },
    is_business: { type: 'boolean' },
    is_group_admin: { type: 'boolean' },
    do_not_campaign: { type: 'boolean' },
    has_replied: { type: 'boolean' },
    messages_sent: { type: 'number' },
    messages_received: { type: 'number' },
    group_messages: { type: 'number' },
    last_message_at: { type: 'date' },
    last_sent_at: { type: 'date' },
    last_received_at: { type: 'date' },
  },
  defaultSort: { imported_at: -1 },
};

/** Column filters and sorting of the extracted contacts table. */
export const CONTACT_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: {
    display_name: 'display_name',
    name: 'name',
    push_name: 'push_name',
    phone: 'phone',
    country: 'country',
    groups: 'groups.name',
    communities: 'communities.name',
    groups_count: 'groups_count',
    admin_of: 'admin_of',
    messages_count: 'messages_count',
    last_message_at: 'last_message_at',
    is_lead: 'is_lead',
    is_duncit_user: 'is_duncit_user',
    is_business: 'is_business',
    extracted_at: 'extracted_at',
    accounts: 'accounts.phone',
  },
  filterFields: {
    display_name: { type: 'string' },
    accounts: { path: 'accounts.phone', type: 'string' },
    name: { type: 'string' },
    push_name: { type: 'string' },
    phone: { type: 'string' },
    country: { type: 'enum' },
    groups: { path: 'groups.name', type: 'string' },
    communities: { path: 'communities.name', type: 'string' },
    groups_count: { type: 'number' },
    admin_of: { type: 'number' },
    messages_count: { type: 'number' },
    last_message_at: { type: 'date' },
    last_message_text: { type: 'string' },
    has_name: { type: 'boolean' },
    is_lead: { type: 'boolean' },
    is_duncit_user: { type: 'boolean' },
    is_business: { type: 'boolean' },
    is_my_contact: { type: 'boolean' },
    is_blocked: { type: 'boolean' },
    number_hidden: { type: 'boolean' },
    extracted_at: { type: 'date' },
  },
  defaultSort: { has_name: -1, display_name: 1, phone: 1 },
};

export const GROUP_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: {
    name: 'name',
    community_name: 'community_name',
    members_count: 'members_count',
    visible_members: 'visible_members',
    group_created_at: 'group_created_at',
    ai_city: 'ai_city',
    ai_topic: 'ai_topic',
    synced_at: 'synced_at',
    accounts: 'accounts.phone',
  },
  filterFields: {
    name: { type: 'string' },
    accounts: { path: 'accounts.phone', type: 'string' },
    community_name: { type: 'string' },
    members_count: { type: 'number' },
    visible_members: { type: 'number' },
    is_announce: { type: 'boolean' },
    is_admin: { type: 'boolean' },
    group_created_at: { type: 'date' },
    ai_city: { type: 'string' },
    ai_area: { type: 'string' },
    ai_topic: { type: 'string' },
    ai_user_type: { type: 'string' },
    ai_tags: { type: 'string' },
  },
  defaultSort: { name: 1 },
};

export const COMMUNITY_TABLE: TableEntityConfig = {
  searchFields: [],
  sortFields: { name: 'name', groups_count: 'groups_count', members_count: 'members_count', accounts: 'accounts.phone' },
  filterFields: { name: { type: 'string' }, accounts: { path: 'accounts.phone', type: 'string' }, groups_count: { type: 'number' }, members_count: { type: 'number' } },
  defaultSort: { name: 1 },
};

/** `is_false` must also find rows stored before the flag existed. */
export function relaxFalseFilters(filters: TableFilterInput[] | null | undefined, config: TableEntityConfig) {
  const all = filters ?? [];
  const isFlag = (f: TableFilterInput) => f.op === 'is_false' && config.filterFields[f.field]?.type === 'boolean';
  return {
    rest: all.filter((f) => !isFlag(f)),
    falsy: all.filter(isFlag).map((f): Condition => ({ [config.filterFields[f.field].path ?? f.field]: { $ne: true } })),
  };
}

export interface WaQuery {
  search?: string | null;
  page?: number | null;
  page_size?: number | null;
  sort_by?: string | null;
  sort_dir?: string | null;
  community_jid?: string | null;
  group_jid?: string | null;
  /** A linked account, by its number: only what it knows. */
  account?: string | null;
  filters?: TableFilterInput[] | null;
  advanced?: WaLeadFilter | null;
  list_id?: string | null;
}

const NAME_FIELDS = ['name', 'push_name', 'phone'];
const CONTACT_SEARCH = ['display_name', 'name', 'push_name', 'phone', 'groups.name'];

function tablePart(query: WaQuery, config: TableEntityConfig): Condition {
  const { rest, falsy } = relaxFalseFilters(query.filters, config);
  return together([buildTableFilter({ filters: rest }, config), ...falsy], {});
}

function searchPart(search: string | null | undefined, fields: readonly string[]): Condition {
  const term = (search ?? '').trim();
  if (!term) return {};
  const rx = escapedSearchRegex(term);
  return { $or: fields.map((field) => ({ [field]: rx })) };
}

/** A list's own rule: its manual members, or what its saved filter matches. */
async function listPart(listId: string | null | undefined): Promise<Condition> {
  if (!listId) return {};
  const doc = await WaLeadListModel.findOne({ _id: listId, connection_key: KEY }).lean();
  if (!doc) throw badFilter('This list no longer exists.');
  if (doc.kind === 'MANUAL') return { list_ids: new Types.ObjectId(listId) };
  return compileLeadFilter(doc.filter as WaLeadFilter | null);
}

/** The whole Mongo filter of a leads query. */
export async function leadQueryFilter(query: WaQuery | null | undefined): Promise<Condition> {
  const q = query ?? {};
  const parts = [
    tablePart(q, LEAD_TABLE),
    searchPart(q.search, NAME_FIELDS),
    compileLeadFilter(q.advanced),
    await listPart(q.list_id),
    q.account ? { source_account: q.account } : {},
  ];
  return together(parts, { connection_key: KEY });
}

/** The whole Mongo filter of a contacts query. */
export function contactQueryFilter(query: WaQuery | null | undefined): Condition {
  const q = query ?? {};
  const own: Condition = { connection_key: KEY };
  if (q.group_jid) own['groups.jid'] = q.group_jid;
  if (q.community_jid) own['communities.jid'] = q.community_jid;
  if (q.account) own['accounts.phone'] = q.account;
  return together([tablePart(q, CONTACT_TABLE), searchPart(q.search, CONTACT_SEARCH)], own);
}

/** The filter of the groups and communities tables. */
export function groupQueryFilter(query: WaQuery | null | undefined, config: TableEntityConfig): Condition {
  const q = query ?? {};
  const own: Condition = { connection_key: KEY };
  if (q.community_jid && config === GROUP_TABLE) own.community_jid = q.community_jid;
  if (q.account) own['accounts.phone'] = q.account;
  return together([tablePart(q, config), searchPart(q.search, ['name'])], own);
}

/** A table's order as the client asked for it; the id keeps it stable when many rows share a value. */
export function pageSort(query: WaQuery, table: TableEntityConfig): Record<string, 1 | -1> {
  const dir: 1 | -1 = query.sort_dir === 'asc' ? 1 : -1;
  const path = query.sort_by && Object.hasOwn(table.sortFields, query.sort_by) ? table.sortFields[query.sort_by] : null;
  return { ...(path ? { [path]: dir } : table.defaultSort), _id: 1 };
}

/** Rows `row_from` to `row_to` of the leads a query lists, counted from 1 in its sort order. */
async function leadRowsFilter(selection: WaSelection): Promise<Condition> {
  const from = selection.row_from ?? 0;
  const to = selection.row_to ?? 0;
  if (from < 1 || to < from) throw badFilter('Give a first row of 1 or more and a last row that is not before it.');
  const query = selection.query ?? {};
  const rows = await WaUserLeadModel.find(await leadQueryFilter(query))
    .sort(pageSort(query, LEAD_TABLE))
    .skip(from - 1)
    .limit(to - from + 1)
    .select('_id')
    .lean<{ _id: Types.ObjectId }[]>();
  if (rows.length === 0) throw badFilter('No lead is in those rows.');
  return { connection_key: KEY, _id: { $in: rows.map((row) => row._id) } };
}

/** The leads an action covers: the ticked ones, a range of rows, or everything the view matches. */
export function leadSelectionFilter(selection: WaSelection): Promise<Condition> {
  const ranged = selection.row_from != null || selection.row_to != null;
  return ranged ? leadRowsFilter(selection) : selectionFilter(selection, leadQueryFilter);
}

/** The rows an action covers, as a filter: the ticked ids, or everything the query matches. */
export async function selectionFilter(
  selection: WaSelection,
  fromQuery: (query: WaQuery | null | undefined) => Condition | Promise<Condition>
): Promise<Condition> {
  if (selection.all_matching) return fromQuery(selection.query);
  const ids = [...new Set(selection.ids ?? [])].filter((id) => Types.ObjectId.isValid(id));
  if (ids.length === 0) throw badFilter('Select at least one row.');
  return { connection_key: KEY, _id: { $in: ids.map((id) => new Types.ObjectId(id)) } };
}

export interface WaSelection {
  ids?: string[] | null;
  all_matching?: boolean | null;
  query?: WaQuery | null;
  /** Leads only: rows of `query`, counted from 1. */
  row_from?: number | null;
  row_to?: number | null;
}
