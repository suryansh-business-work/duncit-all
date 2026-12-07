import type { CrmServiceTargetKind } from '@duncit/utils';

/** The crmLeadConfig lists the editor's pickers offer (the portal's useCrmConfig). */
export const CONFIG_LISTS = [
  'venue_types',
  'space_types',
  'venue_event_suitability',
  'week_days',
  'booking_notices',
  'pricing_models',
  'amenities',
  'lead_sources',
  'venue_lead_statuses',
  'host_lead_statuses',
  'ecomm_lead_statuses',
  'creator_lead_statuses',
  'community_lead_statuses',
  'priorities',
  'host_types',
  'host_interests',
  'audience_sizes',
  'frequencies',
  'revenue_models',
  'host_intent_scores',
  'creator_platforms',
  'collaboration_types',
  'community_types',
  'community_platforms',
] as const;

export type ConfigList = (typeof CONFIG_LISTS)[number];

/** The crmLeadConfig list that holds one lead kind's statuses (its Lead Stages, in funnel order). */
export type StatusList = Extract<ConfigList, `${string}_lead_statuses`>;

interface FieldBase {
  name: string;
  /** Copy keys, the portal form's own. */
  labelKey: string;
  hintKey?: string;
  placeholderKey?: string;
  /** Marked as required; what enforces it is the shared schema. */
  required?: boolean;
  /** Shown, and sent, only while the list field holds this value. */
  onlyWith?: { field: string; value: string };
}

/** One member per control type, so a field narrows by its type. */
type Plain<T extends string> = T extends string ? { type: T } : never;

/** One control of the lead editor. `location`, `categories`, `assignee` and `linkedHosts` hold two values each. */
export type EditorField = FieldBase &
  (
    | Plain<'text' | 'multiline' | 'link' | 'int' | 'float' | 'toggle' | 'date' | 'tags'>
    | Plain<'superCategory' | 'categories' | 'location' | 'contacts' | 'socialLinks'>
    | Plain<'dynamic' | 'assignee' | 'followUp' | 'linkedHosts'>
    | { type: 'services'; appliesTo: CrmServiceTargetKind }
    | { type: 'choice'; list: ConfigList; allowNone: boolean; forwardOnly?: boolean }
    | { type: 'multi'; list: ConfigList }
    | { type: 'image'; folder: string; shape: 'circle' | 'square' }
    | { type: 'media'; folder: string; media: 'image' | 'video' }
  );

export type FieldType = EditorField['type'];
export type FieldOf<T extends FieldType> = Extract<EditorField, { type: T }>;

/** A collapsible card of the editor, as one accordion of the portal's form. */
export interface EditorSection {
  id: string;
  titleKey: string;
  fields: EditorField[];
}

/**
 * How one value is held, read back and sent:
 * - `text` trimmed text · `option` a picked value as it is · `id` blank is null
 * - `number` text in the form, a number (or null) to the API
 * - `flag` yes/no · `date` an ISO day or null
 * - `list` picked values · `ids` the same, blanks dropped · `tags` typed words, once each · `links` trimmed URLs
 * - `contacts`, `services`, `socialLinks`, `json` their own cleaning
 * - `shown` read with the lead, never sent
 */
export type ValueType =
  | 'text'
  | 'option'
  | 'id'
  | 'number'
  | 'flag'
  | 'date'
  | 'list'
  | 'ids'
  | 'tags'
  | 'links'
  | 'contacts'
  | 'services'
  | 'socialLinks'
  | 'json'
  | 'shown';

export interface ValueSpec {
  name: string;
  type: ValueType;
  labelKey: string;
}

type PairType = 'location' | 'categories' | 'assignee' | 'linkedHosts';

const ONE_VALUE: Record<Exclude<FieldType, PairType>, ValueType> = {
  text: 'text',
  multiline: 'text',
  link: 'text',
  int: 'number',
  float: 'number',
  toggle: 'flag',
  date: 'date',
  followUp: 'date',
  tags: 'tags',
  superCategory: 'id',
  contacts: 'contacts',
  socialLinks: 'socialLinks',
  services: 'services',
  dynamic: 'json',
  choice: 'option',
  multi: 'list',
  image: 'text',
  media: 'links',
};

const PAIRS: Record<PairType, ValueSpec[]> = {
  location: [
    { name: 'city', type: 'text', labelKey: 'crm.common.city' },
    { name: 'area', type: 'text', labelKey: 'crm.forms.areaLocality' },
  ],
  categories: [
    { name: 'category_ids', type: 'list', labelKey: 'crm.common.category' },
    { name: 'sub_category_ids', type: 'list', labelKey: 'crm.common.subCategory' },
  ],
  assignee: [
    { name: 'assigned_user_id', type: 'id', labelKey: 'crm.forms.assignedTo' },
    { name: 'assigned_to', type: 'text', labelKey: 'crm.forms.assignedTo' },
  ],
  linkedHosts: [
    { name: 'linked_host_ids', type: 'ids', labelKey: 'crm.forms.linkedHostLeads' },
    { name: 'linked_hosts', type: 'shown', labelKey: 'crm.forms.linkedHostLeads' },
  ],
};

const isPair = (type: FieldType): type is PairType => type in PAIRS;

/** The form values one control holds. */
export const fieldValues = (field: EditorField): ValueSpec[] =>
  isPair(field.type)
    ? PAIRS[field.type]
    : [{ name: field.name, type: ONE_VALUE[field.type], labelKey: field.labelKey }];

/** A section's values, by name: what its error count and its card cover. */
export const sectionPaths = (section: EditorSection): string[] =>
  section.fields.flatMap(fieldValues).map((value) => value.name);

/** Whether the field is in use now (the other venue type only once Other is picked). */
export function fieldInUse(field: EditorField, values: Record<string, unknown>): boolean {
  if (!field.onlyWith) return true;
  const list = values[field.onlyWith.field];
  return Array.isArray(list) && list.includes(field.onlyWith.value);
}
