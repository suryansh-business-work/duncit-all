import {
  WaCommunityModel,
  WaContactModel,
  WaGroupModel,
  WaUserLeadModel,
  WaExtractionJobModel,
} from './whatsapp.model';
import { createWaClient, type WaClient } from './whatsapp.client';
import { whatsappService } from './whatsapp.service';
import { normalizePhone } from './whatsapp.phone';
import {
  buildTableFilter,
  combineFilters,
  type TableEntityConfig,
  type TableFilterInput,
} from '@utils/table-query';

const KEY = 'default';

/** Column filter + sort allowlist for the WhatsApp user-leads table (search stays on name/phone). */
const USER_LEAD_TABLE_CONFIG: TableEntityConfig = {
  searchFields: [],
  sortFields: {
    name: 'name',
    phone: 'phone',
    source_communities: 'source_communities.name',
    source_groups: 'source_groups.name',
    imported_at: 'imported_at',
  },
  filterFields: {
    name: { type: 'string' },
    phone: { type: 'string' },
    source_communities: { path: 'source_communities.name', type: 'string' },
    source_groups: { path: 'source_groups.name', type: 'string' },
    imported_at: { type: 'date' },
  },
  defaultSort: { imported_at: -1 },
};

export interface ExtractCounts {
  total: number;
  processed: number;
  valid: number;
  invalid: number;
  duplicates: number;
  communities: number;
  groups: number;
  leads_created: number;
}

// --- defensive normalisers (engine shapes vary: whatsapp-web.js / baileys) ----
function pickJid(obj: any): string {
  if (!obj) return '';
  const id = obj.id ?? obj.jid ?? obj.chatId ?? obj;
  if (typeof id === 'string') return id;
  return id?._serialized ?? id?.id ?? '';
}
function jidToPhone(jid: string): string {
  const local = String(jid || '').split('@')[0] ?? '';
  return local.replace(/[^\d]/g, '');
}
function pickName(obj: any): string {
  return obj?.name ?? obj?.subject ?? obj?.pushname ?? obj?.pushName ?? obj?.formattedName ?? '';
}

interface NormalisedContact {
  jid: string;
  phone: string;
  name: string;
  push_name: string;
  is_business: boolean;
  raw: any;
}
function normaliseContact(raw: any): NormalisedContact | null {
  const jid = pickJid(raw);
  const phone = raw?.number ? String(raw.number).replace(/[^\d]/g, '') : jidToPhone(jid);
  if (!jid || !phone) return null;
  // Skip groups/broadcast surfaced by the address book, and `@lid` ids: their
  // digits are WhatsApp's privacy id, not a phone number (the gateway resolves
  // the ones it can to `@c.us` when RESOLVE_LID_TO_PHONE is on).
  if (jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@lid')) return null;
  return {
    jid,
    phone,
    name: pickName(raw),
    push_name: raw?.pushname ?? raw?.pushName ?? '',
    is_business: !!(raw?.isBusiness ?? raw?.isEnterprise),
    raw,
  };
}

async function getClientAndSession() {
  const conn = await whatsappService.getConnection();
  return { conn, client: createWaClient(conn.base_url, conn.api_key), sessionId: conn.session_id };
}

/** Upsert one User Lead by phone, merging source community/group provenance. */
async function upsertLead(args: {
  phone: string;
  name: string;
  contact_jid: string;
  source_account: string;
  community?: { jid: string; name: string } | null;
  group?: { jid: string; name: string } | null;
  raw?: any;
}): Promise<{ created: boolean }> {
  const existing = await WaUserLeadModel.findOne({ connection_key: KEY, phone: args.phone });
  type Ref = { jid: string; name: string };
  const communities: Ref[] = (existing?.source_communities as Ref[]) ?? [];
  const groups: Ref[] = (existing?.source_groups as Ref[]) ?? [];
  if (args.community?.jid && !communities.some((c) => c.jid === args.community!.jid)) {
    communities.push(args.community);
  }
  if (args.group?.jid && !groups.some((g) => g.jid === args.group!.jid)) {
    groups.push(args.group);
  }
  await WaUserLeadModel.updateOne(
    { connection_key: KEY, phone: args.phone },
    {
      $set: {
        name: args.name || existing?.name || '',
        contact_jid: args.contact_jid || existing?.contact_jid || '',
        source_account: args.source_account || existing?.source_account || '',
        source_communities: communities,
        source_groups: groups,
        ...(args.raw ? { raw: args.raw } : {}),
      },
      $setOnInsert: { imported_at: new Date() },
    },
    { upsert: true }
  );
  return { created: !existing };
}

/** Pull the group + contact lists off the gateway, both at once so a slow group
 * read no longer holds up the contacts. A failing list degrades to an empty one;
 * only a total wipe-out (both empty *and* errored) throws. */
async function fetchGroupsAndContacts(
  client: WaClient,
  sessionId: string
): Promise<{ groups: any[]; contacts: any[] }> {
  const grab = async (label: string, p: Promise<any>): Promise<{ rows: any[]; error?: string }> => {
    try {
      const res = await p;
      return { rows: Array.isArray(res) ? res : [] };
    } catch (error) {
      return { rows: [], error: `${label}: ${error instanceof Error ? error.message : String(error)}` };
    }
  };
  const [groups, contacts] = await Promise.all([
    grab('groups', client.listGroups(sessionId)),
    grab('contacts', client.listContacts(sessionId)),
  ]);
  // Joined in a fixed order (groups, then contacts), whichever read failed first.
  const errors = [groups.error, contacts.error].filter((e): e is string => !!e);
  if (groups.rows.length === 0 && contacts.rows.length === 0 && errors.length > 0) {
    throw new Error(errors.join(' | '));
  }
  return { groups: groups.rows, contacts: contacts.rows };
}

/** Cache communities + member groups. Communities = distinct parent JIDs
 * referenced by member groups; returns them so the caller can count/skip them. */
async function cacheGroupTree(groups: any[]): Promise<Set<string>> {
  const nameByJid = new Map<string, string>();
  groups.forEach((g) => nameByJid.set(pickJid(g), pickName(g)));
  const communityJids = new Set(groups.map((g) => g.linkedParentJID).filter((j): j is string => !!j));
  for (const cjid of communityJids) {
    const count = groups.filter((g) => g.linkedParentJID === cjid).length;
    await WaCommunityModel.updateOne(
      { connection_key: KEY, community_jid: cjid },
      { $set: { name: nameByJid.get(cjid) ?? cjid, groups_count: count } },
      { upsert: true }
    );
  }
  for (const g of groups) {
    const jid = pickJid(g);
    if (!jid || communityJids.has(jid)) continue; // skip community parents
    await WaGroupModel.updateOne(
      { connection_key: KEY, group_jid: jid },
      { $set: { name: pickName(g), community_jid: g.linkedParentJID ?? null, raw: g } },
      { upsert: true }
    );
  }
  return communityJids;
}

/** In-memory state for the contact pass: counters, dedupe sets and the bulk ops
 * pending their next flush. */
interface ContactBatch {
  counts: ExtractCounts;
  existingPhones: Set<string>;
  seenJids: Set<string>;
  seenPhones: Set<string>;
  contactOps: any[];
  leadOps: any[];
  source: string;
}

/** Validate + dedupe one raw contact into the batch's pending bulk ops. */
function stageContact(raw: any, batch: ContactBatch): void {
  const c = normaliseContact(raw);
  const norm = c ? normalizePhone(c.phone) : { valid: false, phone: '' };
  if (!c || !norm.valid) {
    batch.counts.invalid += 1;
    return;
  }
  batch.counts.valid += 1;
  if (!batch.seenJids.has(c.jid)) {
    batch.seenJids.add(c.jid);
    batch.contactOps.push({
      updateOne: {
        filter: { connection_key: KEY, contact_jid: c.jid },
        update: { $set: { phone: norm.phone, name: c.name, push_name: c.push_name, is_business: c.is_business, raw: c.raw } },
        upsert: true,
      },
    });
  }
  if (batch.seenPhones.has(norm.phone)) {
    batch.counts.duplicates += 1;
    return;
  }
  batch.seenPhones.add(norm.phone);
  if (batch.existingPhones.has(norm.phone)) batch.counts.duplicates += 1;
  else batch.counts.leads_created += 1;
  batch.leadOps.push({
    updateOne: {
      filter: { connection_key: KEY, phone: norm.phone },
      update: {
        $set: { contact_jid: c.jid, source_account: batch.source, ...(c.name ? { name: c.name } : {}) },
        $setOnInsert: { imported_at: new Date() },
      },
      upsert: true,
    },
  });
}

/** Write out the pending bulk ops and reset them. */
async function flushBatch(batch: ContactBatch): Promise<void> {
  if (batch.contactOps.length) {
    await WaContactModel.bulkWrite(batch.contactOps, { ordered: false });
    batch.contactOps = [];
  }
  if (batch.leadOps.length) {
    await WaUserLeadModel.bulkWrite(batch.leadOps, { ordered: false });
    batch.leadOps = [];
  }
}

/**
 * Core extraction: pull groups + contacts from the gateway, cache communities /
 * groups / contacts, validate each phone, and upsert a deduped lead per valid
 * number. Reports progress + a quality breakdown via `onProgress`. Shared by the
 * synchronous Refresh (sync) and the background extraction job.
 */
async function extractCore(
  onProgress?: (c: ExtractCounts) => Promise<void> | void
): Promise<ExtractCounts> {
  const { conn, client, sessionId } = await getClientAndSession();
  const { groups, contacts } = await fetchGroupsAndContacts(client, sessionId);
  const communityJids = await cacheGroupTree(groups);

  const counts: ExtractCounts = {
    total: contacts.length,
    processed: 0,
    valid: 0,
    invalid: 0,
    duplicates: 0,
    communities: communityJids.size,
    groups: groups.length - communityJids.size,
    leads_created: 0,
  };
  if (onProgress) await onProgress(counts);

  // Fast path: validate + dedupe in memory, then flush batched bulkWrites.
  const batch: ContactBatch = {
    counts,
    existingPhones: new Set<string>(
      (await WaUserLeadModel.distinct('phone', { connection_key: KEY })).map(String)
    ),
    seenJids: new Set<string>(),
    seenPhones: new Set<string>(),
    contactOps: [],
    leadOps: [],
    source: conn.phone ?? '',
  };

  for (let i = 0; i < contacts.length; i += 1) {
    stageContact(contacts[i], batch);
    counts.processed = i + 1;
    if ((i + 1) % 200 === 0) {
      await flushBatch(batch);
      if (onProgress) await onProgress(counts); // also the cancellation checkpoint
    }
  }
  await flushBatch(batch);
  if (onProgress) await onProgress(counts);
  return counts;
}

export const whatsappData = {
  /** Pull groups + contacts from the gateway, upsert the cache (dedupe via unique
   * indexes) and auto-create a User Lead per contact. Returns counts. */
  /** Synchronous extraction (used by the manual Refresh button). */
  sync: () => extractCore(),

  /** Run the extraction for a job id in the background, persisting live progress
   * + the final quality breakdown to the job document. */
  async runExtraction(jobId: string) {
    const save = (patch: Record<string, unknown>) =>
      WaExtractionJobModel.updateOne({ _id: jobId }, { $set: patch });
    try {
      await save({ phase: 'fetching' });
      const counts = await extractCore(async (c) => {
        // Stop early if the user cancelled the job from the UI.
        const current = await WaExtractionJobModel.findById(jobId).select('status').lean();
        if (current?.status === 'CANCELLED') throw new Error('__CANCELLED__');
        await save({ phase: 'contacts', ...c });
      });
      await save({ status: 'DONE', phase: 'done', finished_at: new Date(), ...counts });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Extraction failed';
      if (msg === '__CANCELLED__') {
        await save({ phase: 'cancelled', finished_at: new Date() }); // status already CANCELLED
      } else {
        await save({ status: 'FAILED', phase: 'failed', finished_at: new Date(), error: msg });
      }
    }
  },

  /** Cancel the running extraction (the runner stops at its next checkpoint). */
  async cancelExtraction() {
    await WaExtractionJobModel.updateOne(
      { connection_key: KEY, status: 'RUNNING' },
      { $set: { status: 'CANCELLED' } }
    );
    return WaExtractionJobModel.findOne({ connection_key: KEY }).sort({ started_at: -1 }).lean();
  },

  /** Database-level cleanup: delete invalid-phone leads + contacts and collapse
   * any duplicate leads by phone (keeping the earliest). Fast, bulk deletes. */
  async clean() {
    const leads = await WaUserLeadModel.find({ connection_key: KEY }).select('phone imported_at').lean();
    const invalidLeadIds = leads.filter((l) => !normalizePhone(l.phone).valid).map((l) => l._id);
    const removed_invalid = invalidLeadIds.length
      ? (await WaUserLeadModel.deleteMany({ _id: { $in: invalidLeadIds } })).deletedCount ?? 0
      : 0;

    const dupGroups = await WaUserLeadModel.aggregate([
      { $match: { connection_key: KEY } },
      { $sort: { imported_at: 1 } },
      { $group: { _id: '$phone', ids: { $push: '$_id' }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
    ]);
    let removed_duplicates = 0;
    for (const g of dupGroups) {
      const extra = (g.ids as unknown[]).slice(1);
      removed_duplicates += (await WaUserLeadModel.deleteMany({ _id: { $in: extra } })).deletedCount ?? 0;
    }

    const contacts = await WaContactModel.find({ connection_key: KEY }).select('phone').lean();
    const invalidContactIds = contacts.filter((c) => !normalizePhone(c.phone).valid).map((c) => c._id);
    const removed_contacts = invalidContactIds.length
      ? (await WaContactModel.deleteMany({ _id: { $in: invalidContactIds } })).deletedCount ?? 0
      : 0;

    const remaining = await WaUserLeadModel.countDocuments({ connection_key: KEY });
    return { removed_invalid, removed_duplicates, removed_contacts, remaining };
  },

  /** Start a background extraction (no-op if one is already running). Returns the
   * job immediately; the UI polls extractionStatus() for live progress. */
  async startExtraction() {
    const running = await WaExtractionJobModel.findOne({ connection_key: KEY, status: 'RUNNING' })
      .sort({ started_at: -1 })
      .lean();
    if (running) return running;
    const job = await WaExtractionJobModel.create({ connection_key: KEY, status: 'RUNNING', phase: 'starting' });
    whatsappData.runExtraction(String(job._id)).catch(() => undefined);
    return job.toObject();
  },

  /** Latest extraction job (for progress polling), or null if none yet. */
  extractionStatus() {
    return WaExtractionJobModel.findOne({ connection_key: KEY }).sort({ started_at: -1 }).lean();
  },

  /** Live-fetch a group's members, cache them as contacts and import each as a
   * lead tagged with this group (+ its community). Returns the members. */
  async groupMembers(groupJid: string) {
    const { conn, client, sessionId } = await getClientAndSession();
    const group = await WaGroupModel.findOne({ connection_key: KEY, group_jid: groupJid });
    const detail = await client.getGroup(sessionId, groupJid);
    const participants: any[] = detail?.participants ?? detail?.members ?? [];
    const community = group?.community_jid
      ? { jid: group.community_jid, name: (await communityName(group.community_jid)) }
      : null;
    const members = participants
      .map((p) => normaliseContact(p))
      .filter((m): m is NormalisedContact => m !== null);
    for (const m of members) {
      await upsertLead({
        phone: m.phone,
        name: m.name,
        contact_jid: m.jid,
        source_account: conn.phone ?? '',
        community,
        group: { jid: groupJid, name: group?.name ?? '' },
        raw: m.raw,
      });
    }
    return members.map((m) => ({ jid: m.jid, phone: m.phone, name: m.name, is_business: m.is_business }));
  },

  async listCommunities(opts?: PageOpts) {
    return paginate(WaCommunityModel, { connection_key: KEY }, opts, { name: 1 });
  },
  async listGroups(opts?: PageOpts) {
    return paginate(WaGroupModel, { connection_key: KEY }, opts, { name: 1 });
  },
  async listContacts(opts?: PageOpts) {
    return paginate(WaContactModel, { connection_key: KEY }, opts, { name: 1 });
  },
  async listUserLeads(opts?: PageOpts) {
    return paginate(WaUserLeadModel, { connection_key: KEY }, opts, { imported_at: -1 }, USER_LEAD_TABLE_CONFIG);
  },
  getUserLead: (id: string) => WaUserLeadModel.findById(id).lean(),

  /** All leads matching an optional search (unpaginated — used for export). */
  allUserLeads: (search?: string | null) =>
    WaUserLeadModel.find({
      connection_key: KEY,
      ...(search ? { $or: [{ name: rx(search) }, { phone: rx(search) }] } : {}),
    })
      .sort({ imported_at: -1 })
      .lean(),

  /** Top-of-page dashboard counters. */
  async stats() {
    const [leads, communities, groups, contacts] = await Promise.all([
      WaUserLeadModel.countDocuments({ connection_key: KEY }),
      WaCommunityModel.countDocuments({ connection_key: KEY }),
      WaGroupModel.countDocuments({ connection_key: KEY }),
      WaContactModel.countDocuments({ connection_key: KEY }),
    ]);
    return { total_leads: leads, total_communities: communities, total_groups: groups, total_contacts: contacts };
  },

  /** Edit a single lead's name and/or phone (the phone is re-validated). */
  async updateLead(id: string, input: { name?: string; phone?: string }) {
    const set: Record<string, unknown> = {};
    if (input.name !== undefined) set.name = input.name;
    if (input.phone !== undefined) {
      const { valid, phone } = normalizePhone(input.phone);
      if (!valid) throw new Error('Enter a valid phone number (8–15 digits, with country code).');
      set.phone = phone;
    }
    if (Object.keys(set).length) {
      await WaUserLeadModel.updateOne({ _id: id, connection_key: KEY }, { $set: set });
    }
    return WaUserLeadModel.findOne({ _id: id, connection_key: KEY }).lean();
  },

  /** Delete a single lead. Returns true when a document was removed. */
  async deleteLead(id: string) {
    const res = await WaUserLeadModel.deleteOne({ _id: id, connection_key: KEY });
    return (res.deletedCount ?? 0) > 0;
  },

  /** Bulk-delete leads by id. Returns the number of documents removed. */
  async deleteLeads(ids: string[]) {
    if (!ids.length) return 0;
    const res = await WaUserLeadModel.deleteMany({ _id: { $in: ids }, connection_key: KEY });
    return res.deletedCount ?? 0;
  },

  /** Manually create (or update by phone) a single user lead. Rejects junk. */
  async createLead(input: { phone: string; name?: string; source_account?: string }) {
    const { valid, phone } = normalizePhone(input.phone);
    if (!valid) throw new Error('Enter a valid phone number (8–15 digits, with country code).');
    await upsertLead({
      phone,
      name: input.name ?? '',
      contact_jid: '',
      source_account: input.source_account || 'Manual',
    });
    return WaUserLeadModel.findOne({ connection_key: KEY, phone }).lean();
  },

  /** Bulk import lead rows; validates + dedupes by phone. */
  async importLeads(rows: { phone: string; name?: string }[]) {
    let imported = 0;
    let duplicates = 0;
    let skipped = 0;
    for (const row of rows) {
      const { valid, phone } = normalizePhone(row.phone);
      if (!valid) {
        skipped += 1;
        continue;
      }
      const { created } = await upsertLead({
        phone,
        name: row.name ?? '',
        contact_jid: '',
        source_account: 'Excel Import',
      });
      if (created) imported += 1;
      else duplicates += 1;
    }
    return { imported, duplicates, skipped };
  },
};

function rx(s: string) {
  return new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`), 'i');
}

export interface PageOpts {
  search?: string | null;
  page?: number | null;
  page_size?: number | null;
  sort_by?: string | null;
  sort_dir?: string | null;
  community_jid?: string | null;
  filters?: TableFilterInput[] | null;
}

const SORTABLE = new Set(['name', 'phone', 'imported_at', 'created_at', 'members_count', 'groups_count']);

/** The sort for one page: the table's allowlisted path when it has one, else the legacy set. */
function pageSort(
  o: PageOpts,
  defaultSort: Record<string, 1 | -1>,
  table?: TableEntityConfig
): Record<string, 1 | -1> {
  const dir: 1 | -1 = o.sort_dir === 'asc' ? 1 : -1;
  if (!o.sort_by) return defaultSort;
  if (table && Object.hasOwn(table.sortFields, o.sort_by)) return { [table.sortFields[o.sort_by]]: dir };
  return SORTABLE.has(o.sort_by) ? { [o.sort_by]: dir } : defaultSort;
}

/** Server-side pagination + search + whitelisted sorting (and column filters when `table` is given) → { items, total }. */
async function paginate(
  Model: { find: (f: Record<string, unknown>) => any; countDocuments: (f: Record<string, unknown>) => Promise<number> },
  baseFilter: Record<string, unknown>,
  opts: PageOpts | undefined,
  defaultSort: Record<string, 1 | -1>,
  table?: TableEntityConfig
) {
  const o = opts ?? {};
  const own: Record<string, unknown> = { ...baseFilter };
  if (o.community_jid) own.community_jid = o.community_jid;
  if (o.search) own.$or = [{ name: rx(o.search) }, { phone: rx(o.search) }];
  const filter = table ? combineFilters(own, buildTableFilter({ filters: o.filters }, table)) : own;
  const page = Math.max(1, Math.trunc(o.page ?? 1));
  const pageSize = Math.min(200, Math.max(1, Math.trunc(o.page_size ?? 25)));
  const sort = pageSort(o, defaultSort, table);
  const [items, total] = await Promise.all([
    Model.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Model.countDocuments(filter),
  ]);
  return { items, total, page, page_size: pageSize };
}
async function communityName(jid: string): Promise<string> {
  const c = await WaCommunityModel.findOne({ connection_key: KEY, community_jid: jid }).lean();
  return c?.name ?? jid;
}
