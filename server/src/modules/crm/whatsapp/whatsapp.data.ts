import { GraphQLError } from 'graphql';
import { inSequence } from '@utils/in-sequence';
import {
  WaCommunityModel,
  WaContactModel,
  WaGroupModel,
  WaUserLeadModel,
  WaExtractionJobModel,
} from './whatsapp.model';
import { normalizePhone } from './whatsapp.phone';
import { extractAll, runExtractionJob, syncGroupMembers, displayNameOf } from './whatsapp.extract';
import {
  COMMUNITY_TABLE,
  CONTACT_TABLE,
  contactQueryFilter,
  GROUP_TABLE,
  groupQueryFilter,
  LEAD_TABLE,
  leadQueryFilter,
  leadSelectionFilter,
  pageSort,
  type WaQuery,
  type WaSelection,
} from './whatsapp.filters';
import { leadEditSet, waLeads, type LeadEdit } from './whatsapp.leads';
import { whatsappService } from './whatsapp.service';
import { inBackground } from './whatsapp.logs';
import type { TableEntityConfig } from '@utils/table-query';

const KEY = 'default';
const PAGE_MAX = 200;
/** A RUNNING extraction not touched for this long died with its server; it must not block the next one. */
const STALE_JOB_MS = 10 * 60 * 1000;
const DUPLICATE_KEY = 11000;

export type PageOpts = WaQuery;

type ListModel = {
  find: (f: Record<string, unknown>) => any;
  countDocuments: (f: Record<string, unknown>) => Promise<number>;
};

async function paginate(model: ListModel, filter: Record<string, unknown>, opts: PageOpts | undefined, table: TableEntityConfig) {
  const o = opts ?? {};
  const page = Math.max(1, Math.trunc(o.page ?? 1));
  const pageSize = Math.min(PAGE_MAX, Math.max(1, Math.trunc(o.page_size ?? 25)));
  const [items, total] = await Promise.all([
    model.find(filter).sort(pageSort(o, table)).skip((page - 1) * pageSize).limit(pageSize).select('-raw').lean(),
    model.countDocuments(filter),
  ]);
  return { items, total, page, page_size: pageSize };
}

/** Upsert one lead by phone (added by hand or imported). */
async function upsertLead(args: { phone: string; name: string; source_account: string }): Promise<{ created: boolean }> {
  const res = await WaUserLeadModel.updateOne(
    { connection_key: KEY, phone: args.phone },
    {
      $set: args.name ? { name: args.name, source_account: args.source_account } : { source_account: args.source_account },
      $setOnInsert: { imported_at: new Date(), contact_jid: '' },
    },
    { upsert: true }
  );
  return { created: res.upsertedCount > 0 };
}

async function failStaleJobs(): Promise<void> {
  await WaExtractionJobModel.updateMany(
    { connection_key: KEY, status: 'RUNNING', updated_at: { $lt: new Date(Date.now() - STALE_JOB_MS) } },
    { $set: { status: 'FAILED', phase: 'failed', error: 'The server restarted during this extraction.', finished_at: new Date() } }
  );
}

export const whatsappData = {
  /** Synchronous extraction (the manual Refresh). No lead is created by it. */
  sync: () => extractAll(),

  runExtraction: runExtractionJob,

  /** Cancel the running extraction (the runner stops at its next checkpoint). */
  async cancelExtraction() {
    await WaExtractionJobModel.updateOne({ connection_key: KEY, status: 'RUNNING' }, { $set: { status: 'CANCELLED' } });
    return WaExtractionJobModel.findOne({ connection_key: KEY }).sort({ started_at: -1 }).lean();
  },

  /** Database cleanup: delete invalid-phone leads + contacts and collapse duplicate leads by phone, keeping the earliest. */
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

    // A contact whose number WhatsApp hides has none on purpose; only a number that cannot exist is removed.
    const contacts = await WaContactModel.find({ connection_key: KEY, number_hidden: { $ne: true } }).select('phone').lean();
    const invalidContactIds = contacts.filter((c) => !normalizePhone(c.phone).valid).map((c) => c._id);
    const removed_contacts = invalidContactIds.length
      ? (await WaContactModel.deleteMany({ _id: { $in: invalidContactIds } })).deletedCount ?? 0
      : 0;

    const remaining = await WaUserLeadModel.countDocuments({ connection_key: KEY });
    return { removed_invalid, removed_duplicates, removed_contacts, remaining };
  },

  /** Start a background extraction (no-op if one is already running). The UI polls extractionStatus(). */
  async startExtraction(options: { readMessages?: boolean; account?: string | null } = {}) {
    // An account that is gone is refused here, not minutes later in the job.
    if (options.account) await whatsappService.getConnection(options.account);
    await failStaleJobs();
    const running = await WaExtractionJobModel.findOne({ connection_key: KEY, status: 'RUNNING' })
      .sort({ started_at: -1 })
      .lean();
    if (running) return running;
    const job = await WaExtractionJobModel.create({
      connection_key: KEY,
      status: 'RUNNING',
      phase: 'starting',
      read_messages: options.readMessages === true,
      account_key: options.account ?? null,
    });
    inBackground(whatsappData.runExtraction(String(job._id), options), 'extraction');
    return job.toObject();
  },

  /** Latest extraction job (for progress polling), or null if none yet. */
  extractionStatus() {
    return WaExtractionJobModel.findOne({ connection_key: KEY }).sort({ started_at: -1 }).lean();
  },

  /** Live-fetch a group's members and keep their membership. */
  async groupMembers(groupJid: string) {
    const members = await syncGroupMembers(groupJid);
    return members
      .filter((m) => m.phone)
      .map((m) => ({ jid: m.jid, phone: m.phone, name: displayNameOf(m), is_business: m.is_business }));
  },

  syncGroup: async (groupJid: string): Promise<number> => (await syncGroupMembers(groupJid)).length,

  listCommunities: (opts?: PageOpts) => paginate(WaCommunityModel, groupQueryFilter(opts, COMMUNITY_TABLE), opts, COMMUNITY_TABLE),
  listGroups: (opts?: PageOpts) => paginate(WaGroupModel, groupQueryFilter(opts, GROUP_TABLE), opts, GROUP_TABLE),
  listContacts: (opts?: PageOpts) => paginate(WaContactModel, contactQueryFilter(opts), opts, CONTACT_TABLE),
  async listUserLeads(opts?: PageOpts) {
    return paginate(WaUserLeadModel, await leadQueryFilter(opts), opts, LEAD_TABLE);
  },
  getUserLead: (id: string) => WaUserLeadModel.findById(id).select('-raw').lean(),
  getContact: (id: string) => WaContactModel.findOne({ _id: id, connection_key: KEY }).select('-raw').lean(),

  /** All leads matching a query (unpaginated — used for export). */
  async allUserLeads(query?: PageOpts | null) {
    return WaUserLeadModel.find(await leadQueryFilter(query)).sort({ imported_at: -1 }).select('-raw').lean();
  },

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

  /** Edit a single lead (the phone is re-validated). */
  async updateLead(id: string, input: LeadEdit, byName = '') {
    const set = await leadEditSet(input, byName);
    if (Object.keys(set).length > 0) {
      try {
        await WaUserLeadModel.updateOne({ _id: id, connection_key: KEY }, { $set: set });
      } catch (error) {
        if ((error as { code?: number }).code !== DUPLICATE_KEY) throw error;
        throw new GraphQLError('Another lead already has this number.', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      if (typeof set.phone === 'string') await waLeads.markNewPhones([set.phone]);
    }
    return WaUserLeadModel.findOne({ _id: id, connection_key: KEY }).select('-raw').lean();
  },

  /** Delete a single lead. Returns true when a document was removed. */
  async deleteLead(id: string) {
    return (await whatsappData.deleteLeads([id])) > 0;
  },

  /** Bulk-delete leads by id. Returns the number of documents removed. */
  async deleteLeads(ids: string[]) {
    if (!ids.length) return 0;
    const filter = { _id: { $in: ids }, connection_key: KEY };
    const gone = await WaUserLeadModel.find(filter).select('phone').lean();
    const res = await WaUserLeadModel.deleteMany(filter);
    await waLeads.unmarkPhones(gone.map((lead) => lead.phone));
    return res.deletedCount ?? 0;
  },

  /**
   * Delete the leads a selection covers. `expected` is the number the person confirmed: when leads were
   * added or removed in between, nothing is deleted, so nobody loses rows they never agreed to.
   */
  async deleteSelectedLeads(selection: WaSelection, expected: number) {
    const rows = await WaUserLeadModel.find(await leadSelectionFilter(selection)).select('_id').lean<{ _id: unknown }[]>();
    if (rows.length !== expected) {
      const message = `The selection now holds ${rows.length} leads, not ${expected}. Nothing was deleted. Select the leads again.`;
      throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
    }
    return whatsappData.deleteLeads(rows.map((row) => String(row._id)));
  },

  /** Manually create (or update by phone) a single user lead. Rejects junk. */
  async createLead(input: { phone: string; name?: string; source_account?: string }) {
    const { valid, phone } = normalizePhone(input.phone);
    if (!valid) throw new Error('Enter a valid phone number (8–15 digits, with country code).');
    await upsertLead({ phone, name: input.name ?? '', source_account: input.source_account || 'Manual' });
    await waLeads.markNewPhones([phone]);
    return WaUserLeadModel.findOne({ connection_key: KEY, phone }).select('-raw').lean();
  },

  /** Bulk import lead rows; validates + dedupes by phone. */
  async importLeads(rows: { phone: string; name?: string }[]) {
    let imported = 0;
    let duplicates = 0;
    let skipped = 0;
    const phones: string[] = [];
    // One after another: a number twice in the file is one new lead and one duplicate.
    await inSequence(rows, async (row) => {
      const { valid, phone } = normalizePhone(row.phone);
      if (!valid) {
        skipped += 1;
        return;
      }
      const { created } = await upsertLead({ phone, name: row.name ?? '', source_account: 'Excel Import' });
      phones.push(phone);
      if (created) imported += 1;
      else duplicates += 1;
    });
    await waLeads.markNewPhones([...new Set(phones)]);
    return { imported, duplicates, skipped };
  },
};
