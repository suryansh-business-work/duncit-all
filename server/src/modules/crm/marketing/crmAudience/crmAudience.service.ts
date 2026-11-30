import type { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import { CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { usersByIds } from '@modules/crm/crmUser/crmUser.service';
import type { TableQueryInput } from '@utils/table-query';
import { audienceMemberService } from '../audienceMember.service';
import { compileDefinition } from './crmAudience.compile';
import { customFields } from './crmAudience.custom';
import { CRM_AUDIENCE_FIELDS, noneOption, type FieldDef } from './crmAudience.fields';
import { leadEmail, leadNumber, maskEmail, maskPhone } from './crmAudience.contact';
import { latestEmailChecks } from './crmAudience.lookups';
import { audienceCounts, audienceLeads, audiencePage, audienceRefs, audienceSize, type AudienceLead, type CompiledAudience } from './crmAudience.query';
import { OPS_BY_KIND, type CrmAudienceDefinition, type FieldOption, type Filter } from './crmAudience.types';
import { cleanDefinition, type DefinitionInput } from './crmAudience.validate';

/** A saved CRM list, as far as reading its members goes. */
export interface CrmList {
  _id: Types.ObjectId;
  mode: string;
  lead_types: readonly string[];
  crm_match: string;
  crm_groups: readonly { match?: string | null; rules: readonly { field: string; op: string; value?: string | null; values?: string[] | null }[] }[];
}

/** The definition a saved list stores. It was cleaned when it was saved. */
const definitionOf = (list: CrmList): CrmAudienceDefinition => ({
  lead_types: CRM_LEAD_ENTITY_TYPES.filter((type) => list.lead_types.includes(type)),
  match: list.crm_match === 'ANY' ? 'ANY' : 'ALL',
  groups: list.crm_groups.map((group) => ({
    match: group.match === 'ANY' ? 'ANY' : 'ALL',
    rules: group.rules.map(({ field, op, value, values }) => ({ field, op, value, values })),
  })),
});

/** Who a list holds now: its filters re-run (LIVE), or the members it stored. */
async function compiledList(list: CrmList): Promise<CompiledAudience> {
  if (list.mode === 'LIVE') return compileDefinition(definitionOf(list));
  const held = await Promise.all(
    definitionOf(list).lead_types.map(async (type): Promise<[CrmLeadEntityType, Filter]> => [type, { _id: { $in: await audienceMemberService.ids(list._id, type) } }])
  );
  // A lead moved to another type since is held under its new one, which the list may not draw from.
  const moved = await Promise.all(
    CRM_LEAD_ENTITY_TYPES.filter((type) => !list.lead_types.includes(type)).map(
      async (type): Promise<[CrmLeadEntityType, Filter]> => [type, { _id: { $in: await audienceMemberService.ids(list._id, type) } }]
    )
  );
  return new Map([...held, ...moved.filter(([, filter]) => (filter._id as { $in: unknown[] }).$in.length > 0)]);
}

const iso = (value?: Date | null): string | null => (value ? value.toISOString() : null);

/** One lead as the console lists it. Contacts are masked for a seat that may not read the CRM. */
function toRow(lead: AudienceLead, full: boolean) {
  const email = leadEmail(lead.contacts)?.email ?? '';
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

export interface EmailLead {
  email: string;
  name: string;
  lead_type: CrmLeadEntityType;
  lead_id: Types.ObjectId;
}

export interface NumberLead {
  number: string;
  name: string;
  city: string;
  lead_type: CrmLeadEntityType;
  lead_id: Types.ObjectId;
}

const byText = (a: FieldOption, b: FieldOption) => a.label.localeCompare(b.label);

/** The values this path really holds, across the lead types that have it. */
async function storedValues(path: string, types: readonly CrmLeadEntityType[] = CRM_LEAD_ENTITY_TYPES): Promise<string[]> {
  const sets = await Promise.all(types.map((type) => (LEAD_MODELS[type] as unknown as { distinct(field: string): Promise<unknown[]> }).distinct(path)));
  return [...new Set(sets.flat().filter((value): value is string => typeof value === 'string' && value.trim() !== ''))];
}

async function distinctOptions(def: FieldDef): Promise<FieldOption[]> {
  const values = await storedValues(def.path ?? def.key, def.lead_types);
  return values.map((value) => ({ value, label: value })).sort(byText);
}

async function categoryOptions(level: 'SUPER' | 'CATEGORY' | 'SUB'): Promise<FieldOption[]> {
  const rows = await CategoryModel.find({ level }).select('name').lean<{ _id: unknown; name: string }[]>();
  return rows.map((row) => ({ value: String(row._id), label: row.name })).sort(byText);
}

/** Whoever leads are assigned to now. */
async function staffOptions(): Promise<FieldOption[]> {
  const staff = await usersByIds(await storedValues('assigned_user_id'));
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
      (LEAD_MODELS[type] as unknown as { aggregate<T>(pipeline: object[]): Promise<T[]> }).aggregate<{ _id: string; label: string }>([
        { $match: { 'quality.classification': { $nin: ['', null] } } },
        { $group: { _id: '$quality.classification', label: { $first: '$quality.classification_label' } } },
      ])
    )
  );
  const classes = new Map(perType.flat().map((row) => [row._id, row.label || row._id]));
  return [...classes].map(([value, label]) => ({ value, label })).sort(byText);
}

async function optionsOf(def: FieldDef): Promise<FieldOption[]> {
  const read = async (): Promise<FieldOption[]> => {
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
      default:
        return (def.options ?? []).map((value) => ({ value, label: value }));
    }
  };
  const options = await read();
  return def.nullable ? [noneOption(), ...options] : options;
}

export const crmAudienceService = {
  /** Everything the filter builder can ask, with the values each can be asked for. */
  async fields() {
    const [builtIn, custom] = await Promise.all([
      Promise.all(CRM_AUDIENCE_FIELDS.map(async (def) => ({ def, label: '', options: await optionsOf(def) }))),
      customFields().then((defs) => defs.map((def) => ({ def, label: def.label, options: def.choices }))),
    ]);
    return [...builtIn, ...custom].map(({ def, label, options }) => ({
      key: def.key,
      group: def.group,
      kind: def.kind,
      ops: [...OPS_BY_KIND[def.kind]],
      lead_types: [...(def.lead_types ?? CRM_LEAD_ENTITY_TYPES)],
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

  /**
   * Who an email to this list goes to: one address per lead, each address once,
   * and none that the last check found does not exist. Opt-outs are the send
   * path's own to refuse, on the message it is about to send.
   */
  async emailLeads(list: CrmList): Promise<EmailLead[]> {
    const [leads, checks] = await Promise.all([audienceLeads(await compiledList(list)), latestEmailChecks()]);
    const exists = (email: string) => checks.get(email)?.status !== 'INVALID';
    const seen = new Map<string, EmailLead>();
    for (const lead of leads) {
      const found = leadEmail(lead.contacts, exists);
      if (!found || seen.has(found.email)) continue;
      seen.set(found.email, { email: found.email, name: found.name || lead.name || '', lead_type: lead.lead_type, lead_id: lead._id });
    }
    return [...seen.values()];
  },

  /** Who a WhatsApp message to this list goes to: one number per lead. */
  async numberLeads(list: CrmList): Promise<NumberLead[]> {
    const leads = await audienceLeads(await compiledList(list));
    return leads.flatMap((lead) => {
      const found = leadNumber(lead.contacts);
      return found
        ? [{ number: found.number, name: found.name || lead.name || '', city: lead.city ?? '', lead_type: lead.lead_type, lead_id: lead._id }]
        : [];
    });
  },

  /** The same numbers for leads already known — what a retry re-reads. */
  async numbersFor(refs: readonly { lead_type: CrmLeadEntityType; lead_id: Types.ObjectId }[]): Promise<NumberLead[]> {
    if (refs.length === 0) return [];
    const byType = new Map<CrmLeadEntityType, Types.ObjectId[]>();
    for (const ref of refs) byType.set(ref.lead_type, [...(byType.get(ref.lead_type) ?? []), ref.lead_id]);
    const audience: CompiledAudience = new Map([...byType].map(([type, ids]) => [type, { _id: { $in: ids } }]));
    const leads = await audienceLeads(audience);
    return leads.flatMap((lead) => {
      const found = leadNumber(lead.contacts);
      return found
        ? [{ number: found.number, name: found.name || lead.name || '', city: lead.city ?? '', lead_type: lead.lead_type, lead_id: lead._id }]
        : [];
    });
  },
};
