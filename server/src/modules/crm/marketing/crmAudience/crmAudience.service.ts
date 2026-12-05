import type { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { usersByIds } from '@modules/crm/crmUser/crmUser.service';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { WaLeadListModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import type { TableQueryInput } from '@utils/table-query';
import { audienceMemberService } from '../audienceMember.service';
import { compileDefinition } from './crmAudience.compile';
import { customFields } from './crmAudience.custom';
import { CRM_AUDIENCE_FIELDS, noneOption, type FieldDef } from './crmAudience.fields';
import { leadEmail, leadNumber, maskEmail, maskPhone } from './crmAudience.contact';
import { pathOf } from './crmAudience.plain';
import { audienceCounts, audienceLeads, audiencePage, audienceRefs, audienceSize, type AudienceLead, type CompiledAudience } from './crmAudience.query';
import { SOURCES, WA_SCOPE } from './crmAudience.source';
import { AUDIENCE_LEAD_TYPES, OPS_BY_KIND, allOf, type AudienceLeadType, type CrmAudienceDefinition, type FieldOption, type Filter } from './crmAudience.types';
import { cleanDefinition, type DefinitionInput } from './crmAudience.validate';
import { waPathsOf } from './crmAudience.wa';

/** A saved CRM list, as far as reading its members goes. */
export interface CrmList {
  _id: Types.ObjectId;
  mode: string;
  lead_types: readonly string[];
  search?: string | null;
  crm_match: string;
  crm_groups: readonly { match?: string | null; rules: readonly { field: string; op: string; value?: string | null; values?: string[] | null }[] }[];
}

/** The definition a saved list stores. It was cleaned when it was saved. */
const definitionOf = (list: CrmList): CrmAudienceDefinition => ({
  lead_types: AUDIENCE_LEAD_TYPES.filter((type) => list.lead_types.includes(type)),
  search: list.search ?? '',
  match: list.crm_match === 'ANY' ? 'ANY' : 'ALL',
  groups: list.crm_groups.map((group) => ({
    match: group.match === 'ANY' ? 'ANY' : 'ALL',
    rules: group.rules.map(({ field, op, value, values }) => ({ field, op, value, values })),
  })),
});

/** A LIVE list's matches, without the leads removed from it by hand. */
async function liveList(list: CrmList): Promise<CompiledAudience> {
  const matches = await compileDefinition(definitionOf(list));
  const kept = await Promise.all(
    [...matches].map(async ([type, filter]): Promise<[AudienceLeadType, Filter]> => {
      const removed = await audienceMemberService.removedIds(list._id, type);
      return [type, removed.length > 0 ? allOf([filter, { _id: { $nin: removed } }]) : filter];
    })
  );
  return new Map(kept);
}

/** Who a list holds now: its filters re-run (LIVE), or the members it stored, less the removed. */
export async function compiledList(list: CrmList): Promise<CompiledAudience> {
  if (list.mode === 'LIVE') return liveList(list);
  const stored = async (type: AudienceLeadType) => ({ type, ids: await audienceMemberService.ids(list._id, type) });
  const held = await Promise.all(definitionOf(list).lead_types.map(stored));
  // A lead moved to another type since is held under its new one, which the list may not draw from.
  const moved = await Promise.all(CRM_LEAD_ENTITY_TYPES.filter((type) => !list.lead_types.includes(type)).map(stored));
  const parts = [...held, ...moved.filter((part) => part.ids.length > 0)];
  return new Map(parts.map((part): [AudienceLeadType, Filter] => [part.type, { _id: { $in: part.ids } }]));
}

const iso = (value?: Date | null): string | null => (value ? value.toISOString() : null);

/** One lead as the console lists it. Contacts are masked for a seat that may not read the CRM. */
function toRow(lead: AudienceLead, full: boolean) {
  const email = leadEmail(lead.contacts);
  const phone = leadNumber(lead.contacts)?.number ?? '';
  return {
    id: String(lead._id),
    lead_type: lead.lead_type,
    name: lead.name ?? '',
    city: lead.city ?? '',
    area: lead.area ?? '',
    lead_status: lead.lead_status ?? '',
    priority: lead.priority ?? '',
    lead_source: lead.lead_source ?? '',
    assigned_to: lead.assigned_to ?? '',
    quality_score: lead.quality_score ?? null,
    email: full ? email : maskEmail(email),
    phone: full ? phone : maskPhone(phone),
    last_activity_at: iso(lead.last_activity_at),
    created_at: iso(lead.created_at),
  };
}

async function page(audience: CompiledAudience, full: boolean, input?: TableQueryInput | null) {
  const { docs, ...rest } = await audiencePage(audience, input);
  return { rows: docs.map((lead) => toRow(lead, full)), ...rest };
}

/** A lead as a reference to it. */
export interface LeadRef {
  lead_type: AudienceLeadType;
  lead_id: Types.ObjectId;
}

/** One value a field can be asked for, with the lead types that can have it when that is not all of the field's. */
interface OfferedOption extends FieldOption {
  lead_types?: AudienceLeadType[];
}

interface OfferedField {
  def: FieldDef;
  label: string;
  options: OfferedOption[];
}

const byText = (a: FieldOption, b: FieldOption) => a.label.localeCompare(b.label);
const typesOf = (def: FieldDef): readonly AudienceLeadType[] => def.lead_types ?? AUDIENCE_LEAD_TYPES;

/** The values really stored at these paths of these leads, each once. */
async function storedValues(places: readonly { type: AudienceLeadType; path: string }[]): Promise<string[]> {
  const sets = await Promise.all(places.map(({ type, path }) => SOURCES[type].leads.distinct(path, SOURCES[type].scope)));
  return [...new Set(sets.flat().filter((value): value is string => typeof value === 'string' && value.trim() !== ''))];
}

async function distinctOptions(def: FieldDef): Promise<FieldOption[]> {
  const pathsIn = (type: AudienceLeadType) => (type === 'WA_USER_LEAD' ? waPathsOf(def) : [pathOf(def)]);
  const values = await storedValues(typesOf(def).flatMap((type) => pathsIn(type).map((path) => ({ type, path }))));
  return values.map((value) => ({ value, label: value })).sort(byText);
}

/** Every value once, in the order the lead types first name it, with the types that do. */
function optionsByType(sets: NonNullable<FieldDef['optionsByType']>): OfferedOption[] {
  const namedBy = new Map<string, AudienceLeadType[]>();
  for (const type of AUDIENCE_LEAD_TYPES) {
    for (const value of sets[type]) namedBy.set(value, [...(namedBy.get(value) ?? []), type]);
  }
  return [...namedBy].map(([value, lead_types]) => ({ value, label: value, lead_types }));
}

/** The CRM's own lists of WhatsApp leads, by name. */
async function waListOptions(): Promise<FieldOption[]> {
  const lists = await WaLeadListModel.find(WA_SCOPE).select('name').lean<{ _id: unknown; name: string }[]>();
  return lists.map((list) => ({ value: String(list._id), label: list.name })).sort(byText);
}

async function categoryOptions(level: 'SUPER' | 'CATEGORY' | 'SUB'): Promise<FieldOption[]> {
  const rows = await CategoryModel.find({ level }).select('name').lean<{ _id: unknown; name: string }[]>();
  return rows.map((row) => ({ value: String(row._id), label: row.name })).sort(byText);
}

/** Whoever leads are assigned to now. */
async function staffOptions(): Promise<FieldOption[]> {
  const staff = await usersByIds(await storedValues(CRM_LEAD_ENTITY_TYPES.map((type) => ({ type, path: 'assigned_user_id' }))));
  return staff.map((person) => ({ value: person.id, label: person.name })).sort(byText);
}

async function cityOptions(): Promise<FieldOption[]> {
  const cities: unknown[] = await LocationModel.distinct('city');
  return cities
    .filter((city): city is string => typeof city === 'string' && city.trim() !== '')
    .map((city) => ({ value: city, label: city }))
    .sort(byText);
}

/** The classes leads were scored into, under the names the score gave them. */
async function qualityClasses(): Promise<FieldOption[]> {
  const perType = await Promise.all(
    CRM_LEAD_ENTITY_TYPES.map((type) =>
      SOURCES[type].leads.aggregate<{ _id: string; label: string }>([
        { $match: { 'quality.classification': { $nin: ['', null] } } },
        { $group: { _id: '$quality.classification', label: { $first: '$quality.classification_label' } } },
      ])
    )
  );
  const classes = new Map(perType.flat().map((row) => [row._id, row.label || row._id]));
  return [...classes].map(([value, label]) => ({ value, label })).sort(byText);
}

/** The field's per-type lists with each CRM lead type's configured stages in place of the built-in ones. */
async function withCrmStages(sets: NonNullable<FieldDef['optionsByType']>): Promise<NonNullable<FieldDef['optionsByType']>> {
  const names = await Promise.all(CRM_LEAD_ENTITY_TYPES.map((type) => leadStageService.names(type)));
  return { ...sets, ...Object.fromEntries(CRM_LEAD_ENTITY_TYPES.map((type, i) => [type, names[i]])) };
}

/** What a field can be, read where it is kept. */
function choicesOf(def: FieldDef): Promise<OfferedOption[]> {
  if (def.optionsByType) return withCrmStages(def.optionsByType).then(optionsByType);
  switch (def.optionsFrom) {
    case 'DISTINCT':
      return distinctOptions(def);
    case 'STAFF':
      return staffOptions();
    case 'SUPER_CATEGORIES':
      return categoryOptions('SUPER');
    case 'CATEGORIES':
      return categoryOptions('CATEGORY');
    case 'SUB_CATEGORIES':
      return categoryOptions('SUB');
    case 'LOCATION_CITIES':
      return cityOptions();
    case 'QUALITY_CLASSES':
      return qualityClasses();
    case 'WA_LISTS':
      return waListOptions();
    default:
      return Promise.resolve((def.options ?? []).map((value) => ({ value, label: value })));
  }
}

async function optionsOf(def: FieldDef): Promise<OfferedOption[]> {
  const options = await choicesOf(def);
  return def.nullable ? [noneOption(), ...options] : options;
}

export const crmAudienceService = {
  /** Everything the filter builder can ask, with the values each can be asked for. */
  async fields() {
    const [builtIn, custom] = await Promise.all([
      Promise.all(CRM_AUDIENCE_FIELDS.map(async (def): Promise<OfferedField> => ({ def, label: '', options: await optionsOf(def) }))),
      customFields().then((defs) => defs.map((def): OfferedField => ({ def, label: def.label, options: def.choices }))),
    ]);
    return [...builtIn, ...custom].map(({ def, label, options }) => ({
      key: def.key,
      group: def.group,
      kind: def.kind,
      ops: [...OPS_BY_KIND[def.kind]],
      lead_types: [...typesOf(def)],
      label,
      options,
    }));
  },

  clean: cleanDefinition,

  /** What a definition would hold, before it is saved. */
  async preview(input: DefinitionInput) {
    return audienceCounts(await compileDefinition(await cleanDefinition(input)));
  },

  async previewTable(input: DefinitionInput, full: boolean, query?: TableQueryInput | null) {
    return page(await compileDefinition(await cleanDefinition(input)), full, query);
  },

  async counts(list: CrmList) {
    return audienceCounts(await compiledList(list));
  },

  async size(list: CrmList) {
    return audienceSize(await compiledList(list));
  },

  async membersTable(list: CrmList, full: boolean, query?: TableQueryInput | null) {
    return page(await compiledList(list), full, query);
  },

  /** The leads a list holds right now, as references — what a fixed copy of it stores. */
  async members(list: CrmList) {
    const rows = await audienceRefs(await compiledList(list));
    return rows.map((row) => ({ entity_type: row.lead_type, entity_id: row._id }));
  },

  /** The leads a list's filters match right now, as references — what FIXED and GROWING store. */
  async matches(list: CrmList) {
    const rows = await audienceRefs(await compileDefinition(definitionOf(list)));
    return rows.map((row) => ({ entity_type: row.lead_type, entity_id: row._id }));
  },

  /** Every lead this list holds right now, with the contacts a campaign writes to. */
  async leads(list: CrmList): Promise<AudienceLead[]> {
    return audienceLeads(await compiledList(list));
  },

  /** The same for leads already known — what a retry re-reads. */
  async leadsByRef(refs: readonly LeadRef[]): Promise<AudienceLead[]> {
    if (refs.length === 0) return [];
    const byType = new Map<AudienceLeadType, Types.ObjectId[]>();
    for (const ref of refs) byType.set(ref.lead_type, [...(byType.get(ref.lead_type) ?? []), ref.lead_id]);
    return await audienceLeads(new Map([...byType].map(([type, ids]) => [type, { _id: { $in: ids } }])));
  },
};
