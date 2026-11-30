/**
 * CRM › WhatsApp Leads: the advanced filter. Which fields a rule may name, which operators each takes,
 * and how a filter being edited becomes the one the server reads. Shared by the CRM portal and the
 * Duncit CRM app; the server allows the same keys (whatsapp.filters.ts).
 */
export type WaFilterKind = 'text' | 'list' | 'boolean' | 'number' | 'date';
export type WaFilterFacet =
  | 'cities'
  | 'areas'
  | 'states'
  | 'countries'
  | 'user_types'
  | 'languages'
  | 'tags'
  | 'groups'
  | 'communities'
  | 'stages';

export interface WaFilterField {
  key: string;
  kind: WaFilterKind;
  labelKey: string;
  /** The facet whose values the picker offers. */
  facet?: WaFilterFacet;
  /** Fixed values, for a field that holds a code. */
  options?: readonly { value: string; labelKey: string }[];
}

const STAGE_OPTIONS = [
  { value: 'NEW', labelKey: 'crmWa.stage.new' },
  { value: 'CONTACTED', labelKey: 'crmWa.stage.contacted' },
  { value: 'REPLIED', labelKey: 'crmWa.stage.replied' },
  { value: 'INTERESTED', labelKey: 'crmWa.stage.interested' },
  { value: 'CONVERTED', labelKey: 'crmWa.stage.converted' },
  { value: 'NOT_INTERESTED', labelKey: 'crmWa.stage.notInterested' },
] as const;
const NUMBER_OPTIONS = [
  { value: 'UNKNOWN', labelKey: 'crmWa.number.unknown' },
  { value: 'ON_WHATSAPP', labelKey: 'crmWa.number.on' },
  { value: 'NOT_ON_WHATSAPP', labelKey: 'crmWa.number.off' },
] as const;

export const WA_STAGE_OPTIONS: readonly { value: string; labelKey: string }[] = STAGE_OPTIONS;
export const WA_NUMBER_STATUS_OPTIONS: readonly { value: string; labelKey: string }[] = NUMBER_OPTIONS;

/** The field a new rule starts on. */
const FIRST_FIELD: WaFilterField = { key: 'city', kind: 'text', labelKey: 'crmWa.field.city', facet: 'cities' };

export const WA_FILTER_FIELDS: readonly WaFilterField[] = [
  FIRST_FIELD,
  { key: 'area', kind: 'text', labelKey: 'crmWa.field.area', facet: 'areas' },
  { key: 'state', kind: 'text', labelKey: 'crmWa.field.state', facet: 'states' },
  { key: 'country', kind: 'text', labelKey: 'crmWa.field.country', facet: 'countries' },
  { key: 'user_type', kind: 'text', labelKey: 'crmWa.field.userType', facet: 'user_types' },
  { key: 'tags', kind: 'list', labelKey: 'crmWa.field.tags', facet: 'tags' },
  { key: 'ai_tags', kind: 'list', labelKey: 'crmWa.field.aiTags', facet: 'tags' },
  { key: 'source_group_jids', kind: 'list', labelKey: 'crmWa.field.group', facet: 'groups' },
  { key: 'source_groups', kind: 'list', labelKey: 'crmWa.field.groupName' },
  { key: 'source_communities', kind: 'list', labelKey: 'crmWa.field.community' },
  { key: 'stage', kind: 'text', labelKey: 'crmWa.field.stage', options: STAGE_OPTIONS },
  { key: 'language', kind: 'text', labelKey: 'crmWa.field.language', facet: 'languages' },
  { key: 'name', kind: 'text', labelKey: 'crmWa.field.name' },
  { key: 'push_name', kind: 'text', labelKey: 'crmWa.field.pushName' },
  { key: 'phone', kind: 'text', labelKey: 'crmWa.field.phone' },
  { key: 'notes', kind: 'text', labelKey: 'crmWa.field.notes' },
  { key: 'ai_summary', kind: 'text', labelKey: 'crmWa.field.aiSummary' },
  { key: 'last_message_text', kind: 'text', labelKey: 'crmWa.field.lastMessage' },
  { key: 'source_account', kind: 'text', labelKey: 'crmWa.field.account' },
  { key: 'number_status', kind: 'text', labelKey: 'crmWa.field.numberStatus', options: NUMBER_OPTIONS },
  { key: 'is_duncit_user', kind: 'boolean', labelKey: 'crmWa.field.duncitUser' },
  { key: 'do_not_campaign', kind: 'boolean', labelKey: 'crmWa.field.doNotCampaign' },
  { key: 'has_replied', kind: 'boolean', labelKey: 'crmWa.field.hasReplied' },
  { key: 'is_business', kind: 'boolean', labelKey: 'crmWa.field.business' },
  { key: 'is_group_admin', kind: 'boolean', labelKey: 'crmWa.field.groupAdmin' },
  { key: 'is_my_contact', kind: 'boolean', labelKey: 'crmWa.field.myContact' },
  { key: 'messages_sent', kind: 'number', labelKey: 'crmWa.field.messagesSent' },
  { key: 'messages_received', kind: 'number', labelKey: 'crmWa.field.messagesReceived' },
  { key: 'group_messages', kind: 'number', labelKey: 'crmWa.field.groupMessages' },
  { key: 'ai_confidence', kind: 'number', labelKey: 'crmWa.field.aiConfidence' },
  { key: 'imported_at', kind: 'date', labelKey: 'crmWa.field.importedAt' },
  { key: 'last_message_at', kind: 'date', labelKey: 'crmWa.field.lastMessageAt' },
  { key: 'last_sent_at', kind: 'date', labelKey: 'crmWa.field.lastSentAt' },
  { key: 'last_received_at', kind: 'date', labelKey: 'crmWa.field.lastReceivedAt' },
  { key: 'opted_out_at', kind: 'date', labelKey: 'crmWa.field.optedOutAt' },
  { key: 'ai_tagged_at', kind: 'date', labelKey: 'crmWa.field.aiTaggedAt' },
];

export interface WaFilterOp {
  op: string;
  labelKey: string;
  /** What the person types: nothing, one value, several, two, or a number of days. */
  input: 'none' | 'one' | 'many' | 'range' | 'days';
}

const TEXT_OPS: readonly WaFilterOp[] = [
  { op: 'in', labelKey: 'crmWa.op.in', input: 'many' },
  { op: 'not_in', labelKey: 'crmWa.op.notIn', input: 'many' },
  { op: 'contains', labelKey: 'crmWa.op.contains', input: 'one' },
  { op: 'not_contains', labelKey: 'crmWa.op.notContains', input: 'one' },
  { op: 'is_empty', labelKey: 'crmWa.op.empty', input: 'none' },
  { op: 'is_not_empty', labelKey: 'crmWa.op.notEmpty', input: 'none' },
];
const BOOLEAN_OPS: readonly WaFilterOp[] = [
  { op: 'is_true', labelKey: 'crmWa.op.yes', input: 'none' },
  { op: 'is_false', labelKey: 'crmWa.op.no', input: 'none' },
];
const NUMBER_OPS: readonly WaFilterOp[] = [
  { op: 'gte', labelKey: 'crmWa.op.atLeast', input: 'one' },
  { op: 'lte', labelKey: 'crmWa.op.atMost', input: 'one' },
  { op: 'eq', labelKey: 'crmWa.op.equals', input: 'one' },
  { op: 'between', labelKey: 'crmWa.op.between', input: 'range' },
];
const DATE_OPS: readonly WaFilterOp[] = [
  { op: 'last_days', labelKey: 'crmWa.op.lastDays', input: 'days' },
  { op: 'older_days', labelKey: 'crmWa.op.olderDays', input: 'days' },
  { op: 'gte', labelKey: 'crmWa.op.after', input: 'one' },
  { op: 'lte', labelKey: 'crmWa.op.before', input: 'one' },
  { op: 'between', labelKey: 'crmWa.op.between', input: 'range' },
  { op: 'is_empty', labelKey: 'crmWa.op.empty', input: 'none' },
  { op: 'is_not_empty', labelKey: 'crmWa.op.notEmpty', input: 'none' },
];

const OPS: Readonly<Record<WaFilterKind, readonly WaFilterOp[]>> = {
  text: TEXT_OPS,
  list: TEXT_OPS,
  boolean: BOOLEAN_OPS,
  number: NUMBER_OPS,
  date: DATE_OPS,
};

/** The operator a new rule starts with. */
const FIRST_OP: Readonly<Record<WaFilterKind, string>> = { text: 'in', list: 'in', boolean: 'is_true', number: 'gte', date: 'last_days' };

/** A single value AI or an old saved filter may use; shown with the operators of its kind. */
const EXTRA_OPS: readonly WaFilterOp[] = [
  { op: 'eq', labelKey: 'crmWa.op.equals', input: 'one' },
  { op: 'ne', labelKey: 'crmWa.op.notEquals', input: 'one' },
];

export const waFilterField = (key: string): WaFilterField | undefined => WA_FILTER_FIELDS.find((field) => field.key === key);
export const waFilterOps = (kind: WaFilterKind): readonly WaFilterOp[] => OPS[kind];
export const waFilterOp = (kind: WaFilterKind, op: string): WaFilterOp | undefined =>
  OPS[kind].find((item) => item.op === op) ?? EXTRA_OPS.find((item) => item.op === op);

export interface WaFilterRule {
  field: string;
  op: string;
  value?: string | null;
  values?: string[] | null;
}
export interface WaFilterGroup {
  match: 'ALL' | 'ANY';
  rules: WaFilterRule[];
}
export interface WaLeadFilter extends WaFilterGroup {
  groups: WaFilterGroup[];
}

export const WA_FILTER_LIMITS = { rules: 20, groups: 5 } as const;

export const emptyWaFilter = (): WaLeadFilter => ({ match: 'ALL', rules: [], groups: [] });

/** A new rule on a field, with the first operator that field takes. */
export function newWaRule(key: string = FIRST_FIELD.key): WaFilterRule {
  const field = waFilterField(key) ?? FIRST_FIELD;
  return { field: field.key, op: FIRST_OP[field.kind], value: null, values: null };
}

const filled = (value: string | null | undefined): boolean => (value ?? '').trim() !== '';

/** True when a rule has everything its operator needs. */
export function isWaRuleComplete(rule: WaFilterRule): boolean {
  const field = waFilterField(rule.field);
  const op = field ? waFilterOp(field.kind, rule.op) : undefined;
  if (!op) return false;
  if (op.input === 'none') return true;
  if (op.input === 'many') return (rule.values ?? []).some(filled);
  if (op.input === 'range') return (rule.values ?? []).filter(filled).length === 2;
  if (op.input === 'days') return Number(rule.value) > 0;
  return filled(rule.value);
}

const cleanRule = (rule: WaFilterRule): WaFilterRule => ({
  field: rule.field,
  op: rule.op,
  value: (rule.value ?? '').trim() || null,
  values: (rule.values ?? []).map((v) => v.trim()).filter(Boolean),
});

const cleanGroup = (group: WaFilterGroup): WaFilterGroup => ({
  match: group.match,
  rules: group.rules.filter(isWaRuleComplete).map(cleanRule),
});

/** The filter to send: unfinished rules and empty groups left out; null when nothing is left. */
export function toWaFilterInput(filter: WaLeadFilter | null | undefined): WaLeadFilter | null {
  if (!filter) return null;
  const own = cleanGroup(filter);
  const groups = filter.groups.map(cleanGroup).filter((group) => group.rules.length > 0);
  if (own.rules.length === 0 && groups.length === 0) return null;
  return { ...own, groups };
}

/** How many finished rules a filter holds, for its badge. */
export function waRuleCount(filter: WaLeadFilter | null | undefined): number {
  const clean = toWaFilterInput(filter);
  return clean ? clean.rules.length + clean.groups.reduce((sum, group) => sum + group.rules.length, 0) : 0;
}

/** A filter read from the server or AI, with every part present and only known fields. */
export function fromWaFilter(
  filter: { match?: string | null; rules?: readonly WaFilterRule[] | null; groups?: readonly { match?: string | null; rules?: readonly WaFilterRule[] | null }[] | null } | null | undefined,
): WaLeadFilter {
  const group = (g: { match?: string | null; rules?: readonly WaFilterRule[] | null } | null | undefined): WaFilterGroup => ({
    match: g?.match === 'ANY' ? 'ANY' : 'ALL',
    rules: (g?.rules ?? []).filter((r) => waFilterField(r.field)).map((r) => ({ field: r.field, op: r.op, value: r.value ?? null, values: r.values ? [...r.values] : null })),
  });
  return { ...group(filter), groups: (filter?.groups ?? []).map(group) };
}

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** One rule in words, e.g. "City is any of Lucknow, Kanpur". */
export function describeWaRule(rule: WaFilterRule, t: Translate): string {
  const field = waFilterField(rule.field);
  if (!field) return rule.field;
  const op = waFilterOp(field.kind, rule.op);
  const named = (value: string): string => {
    const option = field.options?.find((item) => item.value === value);
    return option ? t(option.labelKey) : value;
  };
  const values = (rule.values?.length ? rule.values : [rule.value ?? '']).filter(filled).map(named).join(', ');
  return [t(field.labelKey), op ? t(op.labelKey) : rule.op, values].filter(Boolean).join(' ');
}
