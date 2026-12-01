import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { chunks } from '@utils/chunks';
import { inSequence } from '@utils/in-sequence';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { AudienceListModel } from '../audienceList.model';
import type { AudienceMemberType } from '../audienceMember.model';
import { listPeople } from '../campaigns/campaignPeople';
import { maskEmail, maskPhone } from '../crmAudience/crmAudience.contact';
import { AudienceContactModel, type AudienceContactDoc } from './audienceContact.model';
import { findContacts, readRecords } from './contactMap.service';
import { FOUND_KINDS, FOUND_SOURCES, isCrmSource, type ContactRecord } from './contactMap.types';

/**
 * What the mapping found for the people of a saved list, kept so the list can
 * say it: which of them gained an address, a number, an Instagram or an account,
 * from where, and how much of it nobody has looked at yet.
 */

/** Who is looking. A seat that may not read the CRM sees masked contacts, and one with no CRM audience not whose lead it was. */
export interface ContactView {
  full: boolean;
  crm: boolean;
}

/** How old what is kept may be before opening a list looks again. The hourly job does it for a list nobody opens. */
const STALE_MS = 60 * 60_000;
const BATCH = 1_000;

const objectId = (id: string) => new Types.ObjectId(id);

interface ListState {
  contacts_checked_at?: Date | null;
  contacts_seen_at?: Date | null;
}

async function stateOf(listId: string): Promise<ListState> {
  const doc = Types.ObjectId.isValid(listId) ? await AudienceListModel.findById(listId).select('contacts_checked_at contacts_seen_at').lean<ListState>() : null;
  if (!doc) throw new GraphQLError('Audience list not found', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

const mark = (listId: string, set: ListState) => AudienceListModel.updateOne({ _id: listId }, { $set: set }, { timestamps: false });

/** Look up everybody in a list and keep what was found. What is no longer so is dropped. */
async function refresh(listId: string, records?: readonly ContactRecord[]): Promise<void> {
  const checked_at = new Date();
  const list_id = objectId(listId);
  const found = await findContacts(await listPeople(listId), records);
  const rows = [...found].flatMap(([person, contacts]) => contacts.map((contact) => ({ person, contact })));
  await inSequence(chunks(rows, BATCH), (batch) =>
    AudienceContactModel.bulkWrite(
      batch.map(({ person, contact: { found: kind, source_id, ...contact } }) => ({
        updateOne: {
          // A list holds accounts and leads alone, and each of them is a record.
          filter: { list_id, entity_type: person.type as AudienceMemberType, entity_id: person.id as Types.ObjectId, found: kind },
          update: { $set: { ...contact, source_id: objectId(source_id), name: person.name, checked_at }, $setOnInsert: { found_at: checked_at } },
          upsert: true,
        },
      })),
      { ordered: false }
    )
  );
  await AudienceContactModel.deleteMany({ list_id, checked_at: { $lt: checked_at } });
  await mark(listId, { contacts_checked_at: checked_at });
}

/** The people of a list that gained something, counted once each. */
async function peopleCount(match: Record<string, unknown>): Promise<number> {
  const rows = await AudienceContactModel.aggregate<{ n: number }>([{ $match: match }, { $group: { _id: { type: '$entity_type', id: '$entity_id' } } }, { $count: 'n' }]);
  return rows[0]?.n ?? 0;
}

async function countBy<K extends string>(list_id: Types.ObjectId, field: 'found' | 'source', order: readonly K[]): Promise<{ key: K; count: number }[]> {
  const rows = await AudienceContactModel.aggregate<{ _id: K; n: number }>([{ $match: { list_id } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
  const counts = new Map(rows.map((row) => [row._id, row.n]));
  return order.map((key) => ({ key, count: counts.get(key) ?? 0 })).filter(({ count }) => count > 0);
}

/** What is kept of a list: how many people gained something, what and from where, and how many since somebody last looked. */
async function summary(listId: string) {
  const state = await stateOf(listId);
  const list_id = objectId(listId);
  const [people, new_people, found, sources] = await Promise.all([
    peopleCount({ list_id }),
    peopleCount({ list_id, ...(state.contacts_seen_at ? { found_at: { $gt: state.contacts_seen_at } } : {}) }),
    countBy(list_id, 'found', FOUND_KINDS),
    countBy(list_id, 'source', FOUND_SOURCES),
  ]);
  return {
    list_id: listId,
    checked_at: state.contacts_checked_at?.toISOString() ?? null,
    people,
    new_people,
    found: found.map(({ key, count }) => ({ found: key, count })),
    sources: sources.map(({ key, count }) => ({ source: key, count })),
  };
}

function shownValue({ found, value }: AudienceContactDoc, full: boolean): string {
  if (full) return value;
  if (found === 'EMAIL') return maskEmail(value);
  return found === 'NUMBER' ? maskPhone(value) : value;
}

/** One found contact, as this person may see it. */
function toPub(doc: AudienceContactDoc, { full, crm }: ContactView) {
  const named = crm || !isCrmSource(doc.source);
  return {
    id: String(doc._id),
    member_type: doc.entity_type,
    member_id: String(doc.entity_id),
    name: doc.name,
    found: doc.found,
    value: shownValue(doc, full),
    via: doc.via,
    source: doc.source,
    source_id: named ? String(doc.source_id) : null,
    source_name: named ? doc.source_name : '',
    found_at: doc.found_at.toISOString(),
  };
}

export const AUDIENCE_CONTACTS_TABLE: TableEntityConfig = {
  // By name only: matching an address somebody may not read would be reading it.
  searchFields: ['name'],
  sortFields: { name: 'name', found: 'found', via: 'via', source: 'source', found_at: 'found_at' },
  filterFields: {
    name: { type: 'string' },
    found: { type: 'enum' },
    via: { type: 'enum' },
    source: { type: 'enum' },
    found_at: { type: 'date' },
  },
  defaultSort: { found_at: -1 },
};

export const audienceContactService = {
  /** What is kept of a list, without looking again. */
  summary,

  /** The same, looked up again first when what is kept is old. */
  async opened(listId: string) {
    const { contacts_checked_at } = await stateOf(listId);
    if (!contacts_checked_at || Date.now() - contacts_checked_at.getTime() > STALE_MS) await refresh(listId);
    return summary(listId);
  },

  /** Look again now. */
  async lookAgain(listId: string) {
    await stateOf(listId);
    await refresh(listId);
    return summary(listId);
  },

  /** Somebody has read what is new. */
  async seen(listId: string) {
    await stateOf(listId);
    await mark(listId, { contacts_seen_at: new Date() });
    return summary(listId);
  },

  async table(listId: string, view: ContactView, input?: TableQueryInput | null) {
    await stateOf(listId);
    const { docs, ...rest } = await runTableQuery<AudienceContactDoc>(AudienceContactModel as never, { list_id: objectId(listId) }, input, AUDIENCE_CONTACTS_TABLE);
    return { rows: docs.map((doc) => toPub(doc, view)), ...rest };
  },

  /** A page of a list's members, each with what was found for them. */
  async onMembers<T extends { id: string }, P extends { rows: T[] }>(page: P, listId: string, view: ContactView) {
    const ids = page.rows.map((row) => objectId(row.id));
    // Ids are never shared between an account and a lead, so the id alone says whose it is.
    const docs = await AudienceContactModel.find({ list_id: objectId(listId), entity_id: { $in: ids } }).sort({ found: 1 }).lean<AudienceContactDoc[]>();
    const rows = page.rows.map((row) => ({ ...row, found_contacts: docs.filter((doc) => String(doc.entity_id) === row.id).map((doc) => toPub(doc, view)) }));
    return { ...page, rows };
  },

  /** Look up every list: the hourly job. How many were. */
  async refreshAll(): Promise<number> {
    const lists = await AudienceListModel.find().select('_id').lean();
    if (lists.length === 0) return 0;
    const records = await readRecords();
    let done = 0;
    await inSequence(lists, async ({ _id }) => {
      try {
        await refresh(String(_id), records);
        done += 1;
      } catch (error) {
        logs.server.error('audienceContact', 'refresh', { error, list_id: String(_id) });
      }
    });
    return done;
  },
};
