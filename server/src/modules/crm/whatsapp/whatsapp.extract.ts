import { setTimeout as sleep } from 'node:timers/promises';
import { inSequence } from '@utils/in-sequence';
import {
  WaCommunityModel,
  WaContactModel,
  WaExtractionJobModel,
  WaGroupModel,
  WaUserLeadModel,
  type WaContactDoc,
} from './whatsapp.model';
import { createWaClient, type GatewayHistoryMessage, type WaClient } from './whatsapp.client';
import { whatsappService } from './whatsapp.service';
import { bulkUpdate, inBatches, type BulkOp } from './whatsapp.bulk';
import { normalizePhone } from './whatsapp.phone';
import { phoneCountry } from './whatsapp.country';
import { duncitUserIds } from './whatsapp.users';
import { errorText, waLogs } from './whatsapp.logs';
import { recordGroupMessages } from './whatsapp.ingest';

/**
 * Extraction: read the linked account's groups with their members, and its contacts, into one row
 * per person that knows every group and community they are in. Nothing becomes a lead here — a person
 * picks contacts and adds them (whatsapp.leads.ts) — but leads that already exist get the groups and
 * names found, so an older lead with no group finally shows where its number came from.
 */
const KEY = 'default';
/** Contacts written per bulk write; also how often progress is saved and a cancel is noticed. */
const BATCH = 500;
/** Groups whose members the page does not hold are asked for one by one, up to this many a run. */
const MAX_GROUP_FETCHES = 60;
/** Recent messages read per group when names and messages are asked for. */
const HISTORY_PER_GROUP = 60;

/** Pauses between the calls that ask WhatsApp for something. Mutable so tests can shorten them. */
export const waExtractTimings = { groupFetchMs: 1_200, historyMs: 1_500 };

export class ExtractionCancelled extends Error {}

export interface ExtractCounts {
  total: number;
  processed: number;
  valid: number;
  invalid: number;
  duplicates: number;
  communities: number;
  groups: number;
  leads_created: number;
  members: number;
  hidden: number;
  named: number;
  already_leads: number;
  duncit_users: number;
}

const emptyCounts = (): ExtractCounts => ({
  total: 0,
  processed: 0,
  valid: 0,
  invalid: 0,
  duplicates: 0,
  communities: 0,
  groups: 0,
  leads_created: 0,
  members: 0,
  hidden: 0,
  named: 0,
  already_leads: 0,
  duncit_users: 0,
});

// --- defensive readers (engine shapes vary: whatsapp-web.js / baileys) ----
interface Raw {
  id?: unknown;
  jid?: unknown;
  chatId?: unknown;
  name?: string | null;
  subject?: string | null;
  pushname?: string | null;
  pushName?: string | null;
  formattedName?: string | null;
  shortName?: string | null;
  verifiedName?: string | null;
  description?: string | null;
  isBusiness?: boolean;
  isEnterprise?: boolean;
  isMyContact?: boolean;
  isBlocked?: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  announce?: boolean;
  createdAt?: number;
  linkedParentJID?: string | null;
  participants?: Raw[];
  members?: Raw[];
}

/** An id as any engine writes it: a string, or an object that carries it. */
export function pickJid(obj: Raw | string | null | undefined): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  const id = (obj.id ?? obj.jid ?? obj.chatId ?? '') as string | { _serialized?: string; id?: string };
  if (typeof id === 'string') return id;
  return id._serialized ?? id.id ?? '';
}
const pickName = (obj: Raw | null | undefined): string =>
  obj?.name ?? obj?.subject ?? obj?.pushname ?? obj?.pushName ?? obj?.formattedName ?? '';
/** A gateway value as text; empty for anything that is not written text or a number. */
const asText = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
const digits = (value: unknown): string => asText(value).replaceAll(/\D/g, '');
/** A name that is only the number again says nothing about the person. */
const realName = (value: unknown, phone: string): string => {
  const name = asText(value).trim();
  return name && digits(name) === phone && !/[a-z]/i.test(name) ? '' : name;
};

const isChatJid = (jid: string): boolean => jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter');
export const isHiddenJid = (jid: string): boolean => jid.endsWith('@lid');

/** The phone of a person's id; empty for a privacy id, whose digits are not a phone number. */
export function phoneOfJid(jid: string): string {
  if (isHiddenJid(jid) || isChatJid(jid)) return '';
  const { valid, phone } = normalizePhone(jid.split('@')[0]);
  return valid ? phone : '';
}

/** A person's id: a number that can exist, or a privacy id. */
const isPerson = (jid: string): boolean => jid !== '' && (isHiddenJid(jid) || phoneOfJid(jid) !== '');

interface Membership {
  jid: string;
  name: string;
  is_admin: boolean;
  community: { jid: string; name: string } | null;
}

export interface Person {
  jid: string;
  phone: string;
  name: string;
  push_name: string;
  short_name: string;
  verified_name: string;
  is_business: boolean;
  is_my_contact: boolean;
  is_blocked: boolean;
  memberships: Membership[];
  raw: Raw;
}

export interface GroupRow {
  jid: string;
  name: string;
  community: { jid: string; name: string } | null;
  participants: Raw[];
  raw: Raw;
}

const blankPerson = (jid: string, raw: Raw): Person => ({
  jid,
  phone: phoneOfJid(jid),
  name: '',
  push_name: '',
  short_name: '',
  verified_name: '',
  is_business: false,
  is_my_contact: false,
  is_blocked: false,
  memberships: [],
  raw,
});

/** Merge one address-book row into the person it is about. */
function addContact(people: Map<string, Person>, raw: Raw): boolean {
  const jid = pickJid(raw);
  if (!isPerson(jid)) return false;
  const person = people.get(jid) ?? blankPerson(jid, {});
  person.name = realName(pickName(raw), person.phone) || person.name;
  person.push_name = realName(raw.pushname ?? raw.pushName, person.phone) || person.push_name;
  person.short_name = realName(raw.shortName, person.phone) || person.short_name;
  person.verified_name = String(raw.verifiedName ?? '').trim() || person.verified_name;
  person.is_business = person.is_business || !!(raw.isBusiness ?? raw.isEnterprise);
  person.is_my_contact = person.is_my_contact || raw.isMyContact === true;
  person.is_blocked = person.is_blocked || raw.isBlocked === true;
  person.raw = raw;
  people.set(jid, person);
  return true;
}

/** Merge one group member into the person it is about. */
function addMember(people: Map<string, Person>, participant: Raw, group: GroupRow): void {
  const jid = pickJid(participant);
  if (!isPerson(jid)) return;
  const person = people.get(jid) ?? blankPerson(jid, participant);
  person.name = person.name || realName(participant.name, person.phone);
  person.memberships.push({
    jid: group.jid,
    name: group.name,
    is_admin: !!(participant.isAdmin ?? participant.isSuperAdmin),
    community: group.community,
  });
  people.set(jid, person);
}

/** The gateway's group rows, with each group's community named. Community parents are not groups. */
export function readGroups(raws: Raw[]): { groups: GroupRow[]; communities: Map<string, string> } {
  const names = new Map<string, string>(raws.map((g) => [pickJid(g), pickName(g)]));
  const communities = new Map<string, string>();
  for (const g of raws) {
    const parent = g.linkedParentJID;
    if (parent) communities.set(parent, names.get(parent) || parent);
  }
  const groups = raws
    .filter((g) => pickJid(g) && !communities.has(pickJid(g)))
    .map((g): GroupRow => {
      const parent = g.linkedParentJID ?? null;
      return {
        jid: pickJid(g),
        name: pickName(g),
        community: parent ? { jid: parent, name: communities.get(parent) ?? '' } : null,
        participants: Array.isArray(g.participants) ? g.participants : [],
        raw: g,
      };
    });
  return { groups, communities };
}

interface Lists {
  groups: Raw[];
  contacts: Raw[];
}

/** Pull both lists at once. One failing list degrades to an empty one; both failing is the run's failure. */
async function fetchLists(client: WaClient, sessionId: string): Promise<Lists> {
  const read = async (label: string, rows: Promise<unknown[]>): Promise<{ rows: Raw[]; error?: string }> => {
    try {
      return { rows: (await rows) as Raw[] };
    } catch (error) {
      await waLogs.error('extraction', error, `Reading the ${label} list failed.`, label);
      return { rows: [], error: `${label}: ${errorText(error)}` };
    }
  };
  const [groups, contacts] = await Promise.all([
    read('groups', client.listGroupsWithMembers(sessionId)),
    read('contacts', client.listContacts(sessionId)),
  ]);
  const errors = [groups.error, contacts.error].filter((e): e is string => !!e);
  if (groups.rows.length === 0 && contacts.rows.length === 0 && errors.length > 0) throw new Error(errors.join(' | '));
  return { groups: groups.rows, contacts: contacts.rows };
}

/** Ask WhatsApp for the members of the groups the page holds none for, slowly and up to a cap. */
async function fillMissingMembers(client: WaClient, sessionId: string, groups: GroupRow[], check: () => Promise<void>): Promise<void> {
  const missing = groups.filter((g) => g.participants.length === 0).slice(0, MAX_GROUP_FETCHES);
  await inSequence(missing, async (group) => {
    await check();
    try {
      const detail = await client.getGroup(sessionId, group.jid);
      group.participants = (detail?.participants ?? detail?.members ?? []) as Raw[];
    } catch (error) {
      await waLogs.error('extraction', error, 'Reading the members of a group failed.', 'members');
    }
    await sleep(waExtractTimings.groupFetchMs);
  });
}

async function saveCommunities(communities: Map<string, string>, groups: GroupRow[]): Promise<void> {
  await inSequence([...communities], async ([jid, name]) => {
    const own = groups.filter((g) => g.community?.jid === jid);
    const members = new Set(own.flatMap((g) => g.participants.map(pickJid)));
    await WaCommunityModel.updateOne(
      { connection_key: KEY, community_jid: jid },
      { $set: { name, groups_count: own.length, members_count: members.size } },
      { upsert: true }
    );
  });
}

const groupSet = (g: GroupRow, at: Date) => {
  // The member list is kept on the members themselves; here it would only repeat it.
  const { participants: _participants, ...raw } = g.raw;
  return {
    name: g.name,
    community_jid: g.community?.jid ?? null,
    community_name: g.community?.name ?? '',
    members_count: g.participants.length,
    visible_members: g.participants.filter((p) => phoneOfJid(pickJid(p))).length,
    description: String(g.raw.description ?? ''),
    is_announce: g.raw.announce === true,
    is_admin: g.raw.isAdmin === true,
    group_created_at: typeof g.raw.createdAt === 'number' ? new Date(g.raw.createdAt * 1000) : null,
    synced_at: at,
    raw,
  };
};

async function saveGroups(groups: GroupRow[], at: Date): Promise<void> {
  if (groups.length === 0) return;
  await bulkUpdate(
    WaGroupModel,
    groups.map((g) => ({
      updateOne: { filter: { connection_key: KEY, group_jid: g.jid }, update: { $set: groupSet(g, at) }, upsert: true },
    })),
    { ordered: false }
  );
}

const uniqueByJid = <T extends { jid: string }>(rows: T[]): T[] => [...new Map(rows.map((r) => [r.jid, r])).values()];

const communitiesOf = (p: Person): { jid: string; name: string }[] =>
  uniqueByJid(p.memberships.map((m) => m.community).filter((c): c is { jid: string; name: string } => c !== null));

interface Marks {
  leads: Set<string>;
  users: Map<string, unknown>;
  source: string;
  at: Date;
}

/** Best name first: the one saved by the account, then the business's, then the person's own. */
export const displayNameOf = (p: Pick<Person, 'name' | 'verified_name' | 'push_name' | 'short_name'>): string =>
  p.name || p.verified_name || p.push_name || p.short_name;

function contactSet(p: Person, marks: Marks) {
  const groups = uniqueByJid(p.memberships).map(({ jid, name, is_admin, community }) => ({
    jid,
    name,
    is_admin,
    community_name: community?.name ?? '',
  }));
  const display = displayNameOf(p);
  const userId = p.phone ? (marks.users.get(p.phone) ?? null) : null;
  return {
    phone: p.phone,
    // A name read off a message earlier is better than none now.
    ...(p.name ? { name: p.name } : {}),
    ...(p.push_name ? { push_name: p.push_name } : {}),
    ...(p.short_name ? { short_name: p.short_name } : {}),
    ...(p.verified_name ? { verified_name: p.verified_name } : {}),
    ...(display ? { display_name: display, has_name: true } : {}),
    is_business: p.is_business,
    is_my_contact: p.is_my_contact,
    is_blocked: p.is_blocked,
    number_hidden: !p.phone,
    country: p.phone ? phoneCountry(p.phone) : '',
    groups,
    communities: communitiesOf(p),
    groups_count: groups.length,
    admin_of: groups.filter((g) => g.is_admin).length,
    source_account: marks.source,
    is_lead: !!p.phone && marks.leads.has(p.phone),
    duncit_user_id: userId,
    is_duncit_user: userId !== null,
    extracted_at: marks.at,
    raw: p.raw,
  };
}

/** What an existing lead learns from an extraction: where it came from and who it is, never less than before. */
export function leadEnrichment(contact: Pick<WaContactDoc, 'push_name' | 'is_business' | 'is_my_contact' | 'is_duncit_user' | 'duncit_user_id' | 'admin_of' | 'country'>) {
  return {
    $set: {
      is_business: !!contact.is_business,
      is_my_contact: !!contact.is_my_contact,
      is_duncit_user: !!contact.is_duncit_user,
      duncit_user_id: contact.duncit_user_id ?? null,
      is_group_admin: (contact.admin_of ?? 0) > 0,
      country: contact.country ?? '',
      ...(contact.push_name ? { push_name: contact.push_name } : {}),
    },
  };
}

type Sources = Pick<WaContactDoc, 'groups' | 'communities'>;

/**
 * Put a person's groups and communities on their lead. Each is taken out by its id and added back, so a
 * renamed group, or one whose community is now known, replaces its old entry instead of standing beside it.
 */
export function leadSourceOps(phone: string, contact: Sources): BulkOp[] {
  const groups = (contact.groups ?? []).map((g) => ({ jid: g.jid, name: g.name, community_name: g.community_name ?? '' }));
  const communities = (contact.communities ?? []).map((c) => ({ jid: c.jid, name: c.name }));
  if (groups.length === 0 && communities.length === 0) return [];
  const filter = { connection_key: KEY, phone };
  const jids = (refs: { jid: string }[]) => ({ jid: { $in: refs.map((ref) => ref.jid) } });
  return [
    { updateOne: { filter, update: { $pull: { source_groups: jids(groups), source_communities: jids(communities) } } } },
    { updateOne: { filter, update: { $push: { source_groups: { $each: groups }, source_communities: { $each: communities } } } } },
  ];
}

async function enrichLeads(people: Person[], marks: Marks): Promise<void> {
  const known = people.filter((p) => p.phone && marks.leads.has(p.phone));
  if (known.length === 0) return;
  const contacts = await WaContactModel.find({ connection_key: KEY, contact_jid: { $in: known.map((p) => p.jid) } }).lean<WaContactDoc[]>();
  const ops: BulkOp[] = contacts.flatMap((c) => [
    { updateOne: { filter: { connection_key: KEY, phone: c.phone }, update: leadEnrichment(c) } },
    ...leadSourceOps(c.phone, c),
    // A lead a person named keeps that name; one with none takes the best known.
    ...(c.display_name
      ? [{ updateOne: { filter: { connection_key: KEY, phone: c.phone, name: { $in: ['', null] } }, update: { $set: { name: c.display_name } } } }]
      : []),
  ]);
  if (ops.length > 0) await bulkUpdate(WaUserLeadModel, ops, { ordered: true });
}

async function savePeople(people: Person[], marks: Marks): Promise<void> {
  if (people.length === 0) return;
  await bulkUpdate(
    WaContactModel,
    people.map((p) => ({
      updateOne: { filter: { connection_key: KEY, contact_jid: p.jid }, update: { $set: contactSet(p, marks) }, upsert: true },
    })),
    { ordered: false }
  );
  await enrichLeads(people, marks);
}

function countPeople(people: Person[], counts: ExtractCounts, marks: Marks): void {
  for (const p of people) {
    counts.members += p.memberships.length;
    if (displayNameOf(p)) counts.named += 1;
    if (!p.phone) {
      counts.hidden += 1;
      counts.invalid += 1;
      continue;
    }
    counts.valid += 1;
    if (marks.leads.has(p.phone)) counts.already_leads += 1;
    if (marks.users.has(p.phone)) counts.duncit_users += 1;
  }
}

async function readMessages(client: WaClient, sessionId: string, groups: GroupRow[], check: () => Promise<void>): Promise<void> {
  await inSequence(groups, async (group) => {
    await check();
    let rows: GatewayHistoryMessage[];
    try {
      rows = await client.history(sessionId, group.jid, HISTORY_PER_GROUP);
    } catch (error) {
      await waLogs.error('extraction', error, 'Reading the recent messages of a group failed.', 'history');
      rows = [];
    }
    if (rows.length > 0) await recordGroupMessages(rows, { jid: group.jid, name: group.name });
    await sleep(waExtractTimings.historyMs);
  });
}

export interface ExtractOptions {
  readMessages?: boolean;
  onProgress?: (counts: ExtractCounts, phase: string) => Promise<void>;
}

/** One whole extraction. `onProgress` is called after every batch and may throw ExtractionCancelled to stop it. */
export async function extractAll(options: ExtractOptions = {}): Promise<ExtractCounts> {
  const conn = await whatsappService.getConnection();
  const client = createWaClient(conn.base_url, conn.api_key);
  const counts = emptyCounts();
  const report = async (phase: string) => options.onProgress?.(counts, phase);

  const lists = await fetchLists(client, conn.session_id);
  const { groups, communities } = readGroups(lists.groups);
  counts.groups = groups.length;
  counts.communities = communities.size;
  await report('members');
  await fillMissingMembers(client, conn.session_id, groups, async () => report('members'));

  const at = new Date();
  await saveGroups(groups, at);
  await saveCommunities(communities, groups);

  const people = new Map<string, Person>();
  for (const raw of lists.contacts) if (!addContact(people, raw)) counts.invalid += 1;
  for (const group of groups) for (const member of group.participants) addMember(people, member, group);
  const all = [...people.values()];
  counts.total = all.length;
  counts.duplicates = lists.contacts.length - new Set(lists.contacts.map(pickJid)).size;

  const phones = all.map((p) => p.phone).filter(Boolean);
  const marks: Marks = {
    leads: new Set((await WaUserLeadModel.distinct('phone', { connection_key: KEY })).map(String)),
    users: await duncitUserIds(phones),
    source: conn.phone ?? '',
    at,
  };
  await inSequence(inBatches(all, BATCH), async (batch) => {
    await savePeople(batch, marks);
    countPeople(batch, counts, marks);
    counts.processed += batch.length;
    await report('contacts');
  });
  if (options.readMessages) {
    await report('messages');
    await readMessages(client, conn.session_id, groups, async () => report('messages'));
  }
  await report('contacts');
  return counts;
}

/** Read one group's members again and save them. Returns the members, newest facts first. */
export async function syncGroupMembers(groupJid: string): Promise<Person[]> {
  const conn = await whatsappService.getConnection();
  const client = createWaClient(conn.base_url, conn.api_key);
  const stored = await WaGroupModel.findOne({ connection_key: KEY, group_jid: groupJid }).lean();
  const detail = (await client.getGroup(conn.session_id, groupJid)) as Raw | null;
  const group: GroupRow = {
    jid: groupJid,
    name: stored?.name || pickName(detail),
    community: stored?.community_jid ? { jid: stored.community_jid, name: stored.community_name ?? '' } : null,
    participants: detail?.participants ?? detail?.members ?? [],
    raw: { ...(stored?.raw as Raw | undefined), ...detail, linkedParentJID: stored?.community_jid ?? null },
  };
  const people = new Map<string, Person>();
  for (const member of group.participants) addMember(people, member, group);
  const members = [...people.values()];
  await saveGroups([group], new Date());
  await saveMembership(members, group);
  return members;
}

/** Add one group to contacts already known, without dropping the other groups a full run found. */
async function saveMembership(members: Person[], group: GroupRow): Promise<void> {
  if (members.length === 0) return;
  const ref = (p: Person) => ({
    jid: group.jid,
    name: group.name,
    community_name: group.community?.name ?? '',
    is_admin: p.memberships.some((m) => m.is_admin),
  });
  const filter = (p: Person) => ({ connection_key: KEY, contact_jid: p.jid });
  await bulkUpdate(
    WaContactModel,
    members.flatMap((p) => [
      { updateOne: { filter: filter(p), update: { $pull: { groups: { jid: group.jid } } } } },
      {
        updateOne: {
          filter: filter(p),
          update: {
            $set: { phone: p.phone, number_hidden: !p.phone, country: p.phone ? phoneCountry(p.phone) : '', extracted_at: new Date() },
            $push: { groups: ref(p) },
            ...(group.community ? { $addToSet: { communities: group.community } } : {}),
          },
          upsert: true,
        },
      },
    ]),
    { ordered: true }
  );
  await WaContactModel.updateMany({ connection_key: KEY, contact_jid: { $in: members.map((p) => p.jid) } }, [
    {
      $set: {
        groups_count: { $size: '$groups' },
        admin_of: { $size: { $filter: { input: '$groups', as: 'g', cond: '$$g.is_admin' } } },
      },
    },
  ]);
}

const HIDDEN_PER_RUN = 40;
export const waResolveTimings = { gapMs: 250 };

/** A number just found may belong to someone already extracted under it: the groups move to that row. */
async function showNumber(contact: Pick<WaContactDoc, '_id' | 'groups' | 'communities'>, phone: string): Promise<void> {
  const twin = await WaContactModel.findOne({ connection_key: KEY, phone, _id: { $ne: contact._id } }).select('groups').lean<WaContactDoc>();
  if (!twin) {
    await WaContactModel.updateOne({ _id: contact._id }, { $set: { phone, number_hidden: false, country: phoneCountry(phone) } });
    return;
  }
  const known = new Set((twin.groups ?? []).map((g) => g.jid));
  const missing = (contact.groups ?? []).filter((g) => !known.has(g.jid));
  await WaContactModel.updateOne(
    { _id: twin._id },
    { $push: { groups: { $each: missing } }, $addToSet: { communities: { $each: contact.communities ?? [] } }, $inc: { groups_count: missing.length } }
  );
  await WaContactModel.deleteOne({ _id: contact._id });
}

/** Ask the gateway for the numbers of contacts WhatsApp hides. Returns how many were found. */
export async function resolveHiddenNumbers(): Promise<number> {
  const conn = await whatsappService.getConnection();
  const client = createWaClient(conn.base_url, conn.api_key);
  const hidden = await WaContactModel.find({ connection_key: KEY, number_hidden: true })
    // Those asked longest ago go first, so repeated runs work through the whole list.
    .sort({ updated_at: 1 })
    .limit(HIDDEN_PER_RUN)
    .select('contact_jid groups communities')
    .lean<WaContactDoc[]>();
  const shown = await inSequence(hidden, async (contact) => {
    const raw = await client.resolvePhone(conn.session_id, contact.contact_jid).catch(async (error: unknown) => {
      await waLogs.error('extraction', error, 'Looking up a hidden number failed.', 'resolve');
      return null;
    });
    const { valid, phone } = normalizePhone(raw);
    if (valid) {
      await showNumber(contact, phone);
    } else {
      // Touched, so the next run asks about the ones not asked yet.
      await WaContactModel.updateOne({ _id: contact._id }, { $set: { number_hidden: true } });
    }
    await sleep(waResolveTimings.gapMs);
    return valid;
  });
  return shown.filter(Boolean).length;
}

/** Run an extraction for a job in the background, saving progress and the final numbers on the job. */
export async function runExtractionJob(jobId: string, options: { readMessages?: boolean } = {}): Promise<void> {
  const save = (patch: Record<string, unknown>) => WaExtractionJobModel.updateOne({ _id: jobId }, { $set: patch });
  try {
    await save({ phase: 'fetching' });
    const counts = await extractAll({
      readMessages: options.readMessages,
      onProgress: async (c, phase) => {
        const current = await WaExtractionJobModel.findById(jobId).select('status').lean();
        if (current?.status === 'CANCELLED') throw new ExtractionCancelled();
        await save({ phase, ...c });
      },
    });
    await save({ status: 'DONE', phase: 'done', finished_at: new Date(), ...counts });
  } catch (error) {
    if (error instanceof ExtractionCancelled) {
      await save({ phase: 'cancelled', finished_at: new Date() }); // status is already CANCELLED
      return;
    }
    await waLogs.error('extraction', error, 'The extraction stopped before it finished.');
    await save({ status: 'FAILED', phase: 'failed', finished_at: new Date(), error: errorText(error) || 'Extraction failed' });
  }
}
