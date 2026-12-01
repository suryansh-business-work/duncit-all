import { GraphQLError } from 'graphql';
import { Types, type PipelineStage } from 'mongoose';
import {
  WaContactModel,
  WaGroupModel,
  WaUserLeadModel,
  WA_LEAD_STAGES,
  type WaContactDoc,
  type WaUserLeadDoc,
} from './whatsapp.model';
import { WA_LIST_KINDS, WaLeadListModel, type WaLeadListDoc, type WaListKind } from './whatsapp.model.ops';
import { bulkUpdate, type BulkOp } from './whatsapp.bulk';
import { leadSourceOps } from './whatsapp.extract';
import { normalizePhone } from './whatsapp.phone';
import { phoneCountry } from './whatsapp.country';
import { duncitUserIds } from './whatsapp.users';
import {
  compileLeadFilter,
  contactQueryFilter,
  leadQueryFilter,
  leadSelectionFilter,
  selectionFilter,
  type WaLeadFilter,
  type WaQuery,
  type WaSelection,
} from './whatsapp.filters';

/**
 * WhatsApp leads: adding picked contacts (never twice), tags, lists, stage, place, the
 * do-not-campaign flag, and the counts the filter pickers show.
 */
const KEY = 'default';
export const LEAD_LIMITS = { tags: 30, tag: 40, text: 120, notes: 5_000, reason: 300, listName: 80, add: 20_000 } as const;
const BATCH = 500;
const FACET_LIMIT = 300;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Tags as stored: trimmed, at most 40 characters each, one of each whatever its letter case. */
export function cleanTags(tags: readonly string[] | null | undefined): string[] {
  const byKey = new Map<string, string>();
  for (const raw of tags ?? []) {
    const tag = raw.trim().replaceAll(/\s+/g, ' ').slice(0, LEAD_LIMITS.tag);
    if (tag && !byKey.has(tag.toLowerCase())) byKey.set(tag.toLowerCase(), tag);
  }
  return [...byKey.values()].slice(0, LEAD_LIMITS.tags);
}

const text = (value: string | null | undefined, max: number = LEAD_LIMITS.text): string => (value ?? '').trim().slice(0, max);

async function listIds(ids: readonly string[] | null | undefined): Promise<Types.ObjectId[]> {
  const asked = [...new Set(ids ?? [])].filter((id) => Types.ObjectId.isValid(id));
  if (asked.length === 0) return [];
  const found = await WaLeadListModel.find({ _id: { $in: asked }, connection_key: KEY, kind: 'MANUAL' }).select('_id').lean();
  if (found.length !== asked.length) throw badInput('Leads can only be put in manual lists that exist.');
  return found.map((doc) => doc._id);
}

/** Facts a lead gets from the groups it came from, once AI has read their names. */
export async function inheritedFrom(groupJids: string[]): Promise<Map<string, Pick<WaUserLeadDoc, 'city' | 'area' | 'state' | 'user_type' | 'ai_tags'>>> {
  const groups = await WaGroupModel.find({ connection_key: KEY, group_jid: { $in: groupJids }, ai_tagged_at: { $ne: null } })
    .select('group_jid ai_city ai_area ai_state ai_tags ai_topic ai_user_type')
    .lean();
  return new Map(
    groups.map((g) => [
      g.group_jid,
      {
        city: g.ai_city,
        area: g.ai_area,
        state: g.ai_state,
        user_type: g.ai_user_type,
        ai_tags: cleanTags([...g.ai_tags, g.ai_topic]),
      },
    ])
  );
}

type Inherited = Awaited<ReturnType<typeof inheritedFrom>>;

/** The first value any of the groups gives, so a lead in one Lucknow group and one unnamed group is in Lucknow. */
export function inheritForLead(jids: readonly string[], facts: Inherited) {
  const own = jids.map((jid) => facts.get(jid)).filter((f): f is NonNullable<typeof f> => !!f);
  const first = (key: 'city' | 'area' | 'state' | 'user_type') => own.map((f) => f[key]).find(Boolean) ?? '';
  return {
    city: first('city'),
    area: first('area'),
    state: first('state'),
    user_type: first('user_type'),
    ai_tags: cleanTags(own.flatMap((f) => f.ai_tags)),
  };
}

interface AddOptions {
  tags: string[];
  lists: Types.ObjectId[];
}

function leadUpsert(contact: WaContactDoc, phone: string, inherited: ReturnType<typeof inheritForLead>, options: AddOptions): BulkOp {
  const addToSet = {
    ...(options.tags.length > 0 ? { tags: { $each: options.tags } } : {}),
    ...(options.lists.length > 0 ? { list_ids: { $each: options.lists } } : {}),
  };
  return {
    updateOne: {
      filter: { connection_key: KEY, phone },
      update: {
        $set: {
          contact_jid: contact.contact_jid,
          source_account: contact.source_account ?? '',
          push_name: contact.push_name ?? '',
          is_business: !!contact.is_business,
          is_my_contact: !!contact.is_my_contact,
          is_group_admin: (contact.admin_of ?? 0) > 0,
          country: contact.country || phoneCountry(phone),
          is_duncit_user: !!contact.is_duncit_user,
          duncit_user_id: contact.duncit_user_id ?? null,
        },
        $setOnInsert: {
          imported_at: new Date(),
          name: contact.display_name ?? '',
          stage: 'NEW',
          group_messages: contact.messages_count ?? 0,
          last_message_at: contact.last_message_at ?? null,
          last_message_text: contact.last_message_text ?? '',
          city: inherited.city,
          area: inherited.area,
          state: inherited.state,
          user_type: inherited.user_type,
          ai_tags: inherited.ai_tags,
        },
        ...(Object.keys(addToSet).length > 0 ? { $addToSet: addToSet } : {}),
      },
      upsert: true,
    },
  };
}

interface AddResult {
  added: number;
  already_leads: number;
  skipped_hidden: number;
  skipped_invalid: number;
}

/** One lead per number, whichever of its contact rows was picked. */
function usable(contacts: WaContactDoc[], result: AddResult): Map<string, WaContactDoc> {
  const byPhone = new Map<string, WaContactDoc>();
  for (const contact of contacts) {
    const { valid, phone } = normalizePhone(contact.phone);
    if (contact.number_hidden || !contact.phone) result.skipped_hidden += 1;
    else if (!valid) result.skipped_invalid += 1;
    else if (!byPhone.has(phone)) byPhone.set(phone, contact);
  }
  return byPhone;
}

async function addBatch(contacts: WaContactDoc[], options: AddOptions, result: AddResult): Promise<void> {
  const byPhone = usable(contacts, result);
  if (byPhone.size === 0) return;
  const facts = await inheritedFrom([...new Set(contacts.flatMap((c) => (c.groups ?? []).map((g) => g.jid)))]);
  const ops = [...byPhone].flatMap(([phone, contact]) => [
    leadUpsert(contact, phone, inheritForLead((contact.groups ?? []).map((g) => g.jid), facts), options),
    ...leadSourceOps(phone, contact),
  ]);
  // In order: a lead must exist before its groups are put on it.
  const res = await bulkUpdate(WaUserLeadModel, ops, { ordered: true });
  result.added += res.upsertedCount;
  result.already_leads += byPhone.size - res.upsertedCount;
  await WaContactModel.updateMany({ connection_key: KEY, phone: { $in: [...byPhone.keys()] } }, { $set: { is_lead: true } });
}

export interface AddContactsInput {
  selection: WaSelection;
  tags?: string[] | null;
  list_id?: string | null;
}

export interface BulkUpdateInput {
  selection: WaSelection;
  add_tags?: string[] | null;
  remove_tags?: string[] | null;
  add_list_ids?: string[] | null;
  remove_list_ids?: string[] | null;
  stage?: string | null;
  city?: string | null;
  area?: string | null;
  state?: string | null;
  user_type?: string | null;
  do_not_campaign?: boolean | null;
  do_not_campaign_reason?: string | null;
}

/** The do-not-campaign fields of a change; none when it leaves the flag alone. Clearing it never clears the person's own opt-out. */
function campaignFields(input: Pick<BulkUpdateInput, 'do_not_campaign' | 'do_not_campaign_reason'>, byName: string): Record<string, unknown> {
  if (typeof input.do_not_campaign !== 'boolean') return {};
  if (!input.do_not_campaign) return { do_not_campaign: false, do_not_campaign_reason: '', do_not_campaign_at: null, do_not_campaign_by: '' };
  const reason = text(input.do_not_campaign_reason, LEAD_LIMITS.reason);
  return { do_not_campaign: true, do_not_campaign_reason: reason, do_not_campaign_at: new Date(), do_not_campaign_by: byName };
}

export function checkStage(stage: string): string {
  if (!(WA_LEAD_STAGES as readonly string[]).includes(stage)) throw badInput(`The stage must be one of ${WA_LEAD_STAGES.join(', ')}.`);
  return stage;
}

function bulkSet(input: BulkUpdateInput, byName: string): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  if (input.stage) set.stage = checkStage(input.stage);
  for (const key of ['city', 'area', 'state', 'user_type'] as const) {
    if (input[key] !== undefined && input[key] !== null) set[key] = text(input[key]);
  }
  return Object.assign(set, campaignFields(input, byName));
}

// --- lists ---------------------------------------------------------------

const SENDABLE = { do_not_campaign: { $ne: true }, opted_out_at: null, number_status: { $ne: 'NOT_ON_WHATSAPP' } };

const listFilter = (doc: WaLeadListDoc): Record<string, unknown> =>
  doc.kind === 'MANUAL'
    ? { connection_key: KEY, list_ids: doc._id }
    : { $and: [{ connection_key: KEY }, compileLeadFilter(doc.filter as WaLeadFilter | null)] };

async function toList(doc: WaLeadListDoc) {
  const filter = listFilter(doc);
  const [leads_count, sendable_count] = await Promise.all([
    WaUserLeadModel.countDocuments(filter),
    WaUserLeadModel.countDocuments({ $and: [filter, SENDABLE] }),
  ]);
  const saved = doc.filter as WaLeadFilter | null;
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description,
    kind: doc.kind,
    filter: saved ? { match: saved.match, rules: saved.rules, groups: saved.groups ?? [] } : null,
    leads_count,
    sendable_count,
    updated_at: doc.updated_at.toISOString(),
  };
}

export interface ListInput {
  name: string;
  description?: string | null;
  kind?: string | null;
  filter?: WaLeadFilter | null;
}

async function saveList(id: string | null | undefined, input: ListInput, byId: string): Promise<WaLeadListDoc> {
  const name = text(input.name, LEAD_LIMITS.listName);
  if (!name) throw badInput('Give the list a name.');
  const kind: WaListKind = WA_LIST_KINDS.find((k) => k === input.kind) ?? 'MANUAL';
  const hasRules = Object.keys(compileLeadFilter(input.filter)).length > 0;
  if (kind !== 'MANUAL' && !hasRules) throw badInput('A saved filter needs at least one rule.');
  const set = { name, description: text(input.description, LEAD_LIMITS.reason), kind, filter: kind === 'MANUAL' ? null : input.filter };
  const taken = await WaLeadListModel.exists({ connection_key: KEY, name, ...(id ? { _id: { $ne: id } } : {}) });
  if (taken) throw badInput('A list with this name already exists.');
  if (!id) return (await WaLeadListModel.create({ connection_key: KEY, ...set, created_by: byId })).toObject();
  const doc = await WaLeadListModel.findOneAndUpdate({ _id: id, connection_key: KEY }, { $set: set }, { returnDocument: 'after' }).lean<WaLeadListDoc>();
  if (!doc) throw new GraphQLError('This list no longer exists.', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

// --- facets --------------------------------------------------------------

type FacetModel = { aggregate: (pipeline: PipelineStage[]) => Promise<{ _id: unknown; n: number; label?: string; community?: string | null }[]> };

/** How often each value of a field occurs, most common first, in the rows `only` matches. */
async function facet(model: FacetModel, path: string, unwind = false, only: Record<string, unknown> = {}) {
  const rows = await model.aggregate([
    { $match: { connection_key: KEY, [path]: { $nin: [null, ''] }, ...only } },
    ...(unwind ? [{ $unwind: `$${path}` }] : []),
    { $group: { _id: `$${path}`, n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: FACET_LIMIT },
  ]);
  return rows.filter((r) => r._id).map((r) => ({ value: String(r._id), label: String(r._id), count: r.n }));
}

/** The same for a `{ jid, name }` list, keyed by the jid and labelled by the name. */
async function refFacet(model: FacetModel, path: string, only: Record<string, unknown> = {}) {
  const rows = await model.aggregate([
    { $match: { connection_key: KEY, ...only } },
    { $unwind: `$${path}` },
    { $group: { _id: `$${path}.jid`, label: { $last: `$${path}.name` }, community: { $last: `$${path}.community_name` }, n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: FACET_LIMIT },
  ]);
  // Two groups of one name are told apart by their community.
  const label = (r: { _id: unknown; label?: string; community?: string | null }) =>
    [r.label || String(r._id), r.community].filter(Boolean).join(' · ');
  return rows.filter((r) => r._id).map((r) => ({ value: String(r._id), label: label(r), count: r.n }));
}

const LeadFacets = WaUserLeadModel as unknown as FacetModel;
const ContactFacets = WaContactModel as unknown as FacetModel;

/** The accounts something was extracted from, also those logged out since, with how many people each knows. */
async function accountFacet() {
  const rows = await ContactFacets.aggregate([
    { $match: { connection_key: KEY } },
    { $unwind: '$accounts' },
    { $group: { _id: '$accounts.phone', n: { $sum: 1 } } },
    { $sort: { n: -1, _id: 1 } },
  ]);
  return rows.filter((r) => r._id).map((r) => ({ value: String(r._id), label: `+${String(r._id)}`, count: r.n }));
}

/** Tags a person set and tags AI set, counted together. */
async function tagFacet() {
  const [own, ai] = await Promise.all([facet(LeadFacets, 'tags', true), facet(LeadFacets, 'ai_tags', true)]);
  const merged = new Map<string, number>();
  for (const row of [...own, ...ai]) merged.set(row.value, (merged.get(row.value) ?? 0) + row.count);
  return [...merged].map(([value, count]) => ({ value, label: value, count })).sort((a, b) => b.count - a.count);
}

/** Add the contacts of a filter, batch after batch, starting after `last`. */
async function addFrom(filter: Record<string, unknown>, options: AddOptions, result: AddResult, last?: Types.ObjectId): Promise<void> {
  // Walked by id, so rows this very call marks as leads cannot shift the pages of an "is not a lead" filter.
  const page = last ? { $and: [filter, { _id: { $gt: last } }] } : filter;
  const contacts = await WaContactModel.find(page).sort({ _id: 1 }).limit(BATCH).select('-raw').lean<WaContactDoc[]>();
  if (contacts.length === 0) return;
  await addBatch(contacts, options, result);
  await addFrom(filter, options, result, contacts.at(-1)?._id);
}

export const waLeads = {
  /** Turn picked contacts into leads; a number already there is updated, never added again. */
  async addContacts(input: AddContactsInput): Promise<AddResult> {
    const filter = await selectionFilter(input.selection, contactQueryFilter);
    const total = await WaContactModel.countDocuments(filter);
    if (total === 0) throw badInput('No contact matches this selection.');
    if (total > LEAD_LIMITS.add) throw badInput(`Add up to ${LEAD_LIMITS.add} contacts at a time. Narrow the filter.`);
    const options: AddOptions = { tags: cleanTags(input.tags), lists: await listIds(input.list_id ? [input.list_id] : []) };
    const result: AddResult = { added: 0, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0 };
    await addFrom(filter, options, result);
    return result;
  },

  /** Change many leads at once; returns how many matched. */
  async bulkUpdate(input: BulkUpdateInput, byName: string): Promise<number> {
    const filter = await leadSelectionFilter(input.selection);
    const set = bulkSet(input, byName);
    const add = { tags: cleanTags(input.add_tags), list_ids: await listIds(input.add_list_ids) };
    const remove = { tags: cleanTags(input.remove_tags), list_ids: (input.remove_list_ids ?? []).filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id)) };
    const addUpdate = {
      ...(add.tags.length > 0 ? { tags: { $each: add.tags } } : {}),
      ...(add.list_ids.length > 0 ? { list_ids: { $each: add.list_ids } } : {}),
    };
    const pull = {
      ...(remove.tags.length > 0 ? { tags: { $in: remove.tags }, ai_tags: { $in: remove.tags } } : {}),
      ...(remove.list_ids.length > 0 ? { list_ids: { $in: remove.list_ids } } : {}),
    };
    const nothing = [set, addUpdate, pull].every((part) => Object.keys(part).length === 0);
    if (nothing) throw badInput('Choose what to change.');
    // The ids are fixed first: changing a field the filter reads must not change who the second update covers.
    const ids = await WaUserLeadModel.find(filter).select('_id').lean();
    if (ids.length === 0) throw badInput('No lead matches this selection.');
    const covered = { _id: { $in: ids.map((doc) => doc._id) } };
    if (Object.keys(pull).length > 0) await WaUserLeadModel.updateMany(covered, { $pull: pull });
    if (Object.keys(set).length > 0 || Object.keys(addUpdate).length > 0) {
      await WaUserLeadModel.updateMany(covered, {
        ...(Object.keys(set).length > 0 ? { $set: set } : {}),
        ...(Object.keys(addUpdate).length > 0 ? { $addToSet: addUpdate } : {}),
      });
    }
    return ids.length;
  },

  async count(query: WaQuery | null | undefined): Promise<number> {
    return WaUserLeadModel.countDocuments(await leadQueryFilter(query));
  },

  async lists() {
    const docs = await WaLeadListModel.find({ connection_key: KEY }).sort({ name: 1 }).lean<WaLeadListDoc[]>();
    return Promise.all(docs.map(toList));
  },

  async saveList(id: string | null | undefined, input: ListInput, byId: string) {
    return toList(await saveList(id, input, byId));
  },

  /** Delete a list; its leads stay. */
  async deleteList(id: string): Promise<boolean> {
    const res = await WaLeadListModel.deleteOne({ _id: id, connection_key: KEY });
    if (!res.deletedCount) return false;
    await WaUserLeadModel.updateMany({ connection_key: KEY, list_ids: id }, { $pull: { list_ids: new Types.ObjectId(id) } });
    return true;
  },

  async leadFacets() {
    const [cities, areas, states, countries, user_types, languages, stages, tags, groups, communities] = await Promise.all([
      facet(LeadFacets, 'city'),
      facet(LeadFacets, 'area'),
      facet(LeadFacets, 'state'),
      facet(LeadFacets, 'country'),
      facet(LeadFacets, 'user_type'),
      facet(LeadFacets, 'language'),
      facet(LeadFacets, 'stage'),
      tagFacet(),
      refFacet(LeadFacets, 'source_groups'),
      refFacet(LeadFacets, 'source_communities'),
    ]);
    return { cities, areas, states, countries, user_types, languages, stages, tags, groups, communities };
  },

  /** What the extracted contacts hold, for the pickers; `account` limits all but the accounts to one account's. */
  async contactFacets(account?: string | null) {
    const only = account ? { 'accounts.phone': account } : {};
    const [groups, communities, countries, accounts] = await Promise.all([
      refFacet(ContactFacets, 'groups', only),
      refFacet(ContactFacets, 'communities', only),
      facet(ContactFacets, 'country', false, only),
      accountFacet(),
    ]);
    return { groups, communities, countries, accounts };
  },

  /** The Duncit account and country of numbers entered by hand or imported, marked on their leads. */
  async markNewPhones(phones: string[]): Promise<void> {
    if (phones.length === 0) return;
    const users = await duncitUserIds(phones);
    await bulkUpdate(
      WaUserLeadModel,
      phones.map((phone) => ({
        updateOne: {
          filter: { connection_key: KEY, phone },
          update: { $set: { country: phoneCountry(phone), is_duncit_user: users.has(phone), duncit_user_id: users.get(phone) ?? null } },
        },
      })),
      { ordered: false }
    );
    await WaContactModel.updateMany({ connection_key: KEY, phone: { $in: phones } }, { $set: { is_lead: true } });
  },

  /** Contacts of deleted leads can be added again. */
  async unmarkPhones(phones: string[]): Promise<void> {
    if (phones.length === 0) return;
    await WaContactModel.updateMany({ connection_key: KEY, phone: { $in: phones } }, { $set: { is_lead: false } });
  },
};

/** Whether a number is one nobody may put in a campaign: flagged in the CRM, or the person asked to stop. */
export async function campaignExcluded(phone: string): Promise<boolean> {
  const lead = await WaUserLeadModel.exists({
    connection_key: KEY,
    phone,
    $or: [{ do_not_campaign: true }, { opted_out_at: { $ne: null } }],
  });
  return lead !== null;
}

export interface LeadEdit {
  name?: string | null;
  phone?: string | null;
  city?: string | null;
  area?: string | null;
  state?: string | null;
  user_type?: string | null;
  language?: string | null;
  tags?: string[] | null;
  stage?: string | null;
  notes?: string | null;
  list_ids?: string[] | null;
  do_not_campaign?: boolean | null;
  do_not_campaign_reason?: string | null;
}

/** The fields one edit of a lead sets; only those it names. */
export async function leadEditSet(input: LeadEdit, byName: string): Promise<Record<string, unknown>> {
  const set: Record<string, unknown> = {};
  if (typeof input.name === 'string') set.name = text(input.name);
  for (const key of ['city', 'area', 'state', 'user_type', 'language'] as const) {
    if (typeof input[key] === 'string') set[key] = text(input[key]);
  }
  if (input.tags) set.tags = cleanTags(input.tags);
  if (input.stage) set.stage = checkStage(input.stage);
  if (typeof input.notes === 'string') set.notes = text(input.notes, LEAD_LIMITS.notes);
  if (input.list_ids) set.list_ids = await listIds(input.list_ids);
  Object.assign(set, campaignFields(input, byName));
  if (typeof input.phone === 'string') {
    const { valid, phone } = normalizePhone(input.phone);
    if (!valid) throw new Error('Enter a valid phone number (8–15 digits, with country code).');
    set.phone = phone;
  }
  return set;
}
