import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { AudienceListModel, type IAudienceList } from './audienceList.model';
import {
  audienceFilter,
  audienceMatchesUser,
  audienceTablePage,
  countMembers,
  memberIdsOf,
  notInAudience,
  storedAudienceFilter,
} from './audience.service';
import { audienceMemberService, type MemberRef } from './audienceMember.service';
import { AudienceContactModel } from './contactMap/audienceContact.model';
import { crmAudienceService } from './crmAudience/crmAudience.service';
import { AUDIENCE_MODES, type AudienceKind, type AudienceMode } from './crmAudience/crmAudience.types';
import { cleanSearch, type DefinitionInput } from './crmAudience/crmAudience.validate';
import { UserModel } from '@modules/access/user/user.model';
import { PORTAL_ROLE_REQUIREMENTS } from '@modules/portals';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { runTableQuery, type TableEntityConfig, type TableFilterOp, type TableQueryInput } from '@utils/table-query';

const LIST_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'description', 'owner'],
  sortFields: {
    name: 'name',
    owner: 'owner',
    created_at: 'created_at',
    updated_at: 'updated_at',
    mode: 'mode',
  },
  filterFields: {
    name: { type: 'string' },
    owner: { type: 'string' },
    mode: { type: 'enum' },
    lead_types: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export interface AudienceListInput {
  name: string;
  description?: string | null;
  owner: string;
  owner_user_id?: string | null;
  filters?: { field: string; op: string; value?: string | null; values?: string[] | null }[] | null;
  search?: string | null;
  mode?: string | null;
}

export interface CrmAudienceListInput {
  name: string;
  description?: string | null;
  owner: string;
  owner_user_id?: string | null;
  mode?: string | null;
  definition: DefinitionInput;
}

/** A usable ObjectId, or null — a malformed id is never persisted. */
const toObjectId = (raw?: string | null) =>
  raw && Types.ObjectId.isValid(raw) ? new Types.ObjectId(raw) : null;

const notFound = () =>
  new GraphQLError('Audience list not found', { extensions: { code: 'NOT_FOUND' } });

const bad = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/**
 * The stored criteria as the shape the audience query expects. Every field the
 * mappers touch has a schema default, so no `??` guards here — the only real
 * conversion is a stored null `value` back to `undefined`, which is what the
 * shared filter engine treats as "not supplied".
 */
const toQueryInput = (doc: IAudienceList): TableQueryInput => ({
  search: doc.search,
  filters: doc.filters.map((f) => ({
    field: f.field,
    // Stored as the API took it; the filter engine drops an op it does not know.
    op: f.op as TableFilterOp,
    value: f.value ?? undefined,
    values: f.values,
  })),
});

/** The people this list holds by hand, as ids the audience filter can use. */
const manualIds = (doc: IAudienceList): Types.ObjectId[] => doc.manual_user_ids ?? [];

/** The people taken out of this list by hand, subtracted from the union. */
const excludedIds = (doc: IAudienceList): Types.ObjectId[] => doc.excluded_user_ids ?? [];

/** How old a GROWING list's stored members may be before a read adds new matches. */
const SYNC_AFTER_MS = 10 * 60 * 1000;

/** Lists saved before CRM audiences carry no kind, and are IN_APP. */
function ofKinds(kinds: readonly AudienceKind[]): Record<string, unknown> {
  if (kinds.includes('IN_APP')) return kinds.includes('CRM') ? {} : { kind: { $ne: 'CRM' } };
  // No kind at all is no list: a seat that may not see CRM lists is left with none when it asks for those alone.
  return kinds.length > 0 ? { kind: 'CRM' } : { _id: { $in: [] } };
}

const modeOf = (doc: IAudienceList): AudienceMode => doc.mode ?? 'LIVE';
const kindOf = (doc: IAudienceList): AudienceKind => doc.kind ?? 'IN_APP';

/** Who the filters of a list match right now, whatever it stores. */
async function matchesNow(doc: IAudienceList): Promise<MemberRef[]> {
  if (kindOf(doc) === 'CRM') return crmAudienceService.matches(doc);
  const ids = await memberIdsOf(await audienceFilter(toQueryInput(doc), manualIds(doc), excludedIds(doc)));
  return ids.map((entity_id) => ({ entity_type: 'USER' as const, entity_id }));
}

/** Store whoever matches now, and when. Members already stored stay. */
async function storeMatches(doc: IAudienceList): Promise<void> {
  await audienceMemberService.add(doc._id, await matchesNow(doc));
  const synced = new Date();
  await AudienceListModel.updateOne({ _id: doc._id }, { $set: { members_synced_at: synced } }, { timestamps: false });
  doc.members_synced_at = synced;
}

/** Add a GROWING list's new matches when its stored members are old, or always when `now`. */
async function grow(doc: IAudienceList, now = false): Promise<void> {
  if (modeOf(doc) !== 'GROWING') return;
  const age = doc.members_synced_at ? Date.now() - doc.members_synced_at.getTime() : Infinity;
  if (now || age > SYNC_AFTER_MS) await storeMatches(doc);
}

/**
 * The accounts an IN_APP list holds, as one filter — the count, the members
 * page, the send list and the popup check all read the same membership, so none
 * of them can forget the subtraction or the mode.
 */
async function membershipFilter(doc: IAudienceList) {
  if (modeOf(doc) === 'LIVE') return audienceFilter(toQueryInput(doc), manualIds(doc), excludedIds(doc));
  await grow(doc);
  const stored = await audienceMemberService.ids(doc._id, 'USER');
  // A FIXED list takes nobody by hand, before or after.
  if (modeOf(doc) === 'FIXED') return storedAudienceFilter(stored);
  return storedAudienceFilter([...stored, ...manualIds(doc)], excludedIds(doc));
}

/** A CRM list, refreshed if it grows. */
async function crmList(doc: IAudienceList, now = false) {
  await grow(doc, now);
  return doc;
}

const sizeOf = async (doc: IAudienceList): Promise<number> =>
  kindOf(doc) === 'CRM' ? crmAudienceService.size(await crmList(doc)) : countMembers(await membershipFilter(doc));

/** The accounts' side of a list: refused on one that holds leads. */
function assertInApp(doc: IAudienceList) {
  if (kindOf(doc) === 'CRM') throw bad('This list holds CRM leads, who have no Duncit account');
}

function assertChangeable(doc: IAudienceList) {
  if (modeOf(doc) === 'FIXED') throw bad('A fixed list never changes: nobody can be added or removed');
}

function cleanMode(raw?: string | null): AudienceMode {
  const picked = AUDIENCE_MODES.find((mode) => mode === (raw ?? 'LIVE'));
  if (!picked) throw bad('Pick how the list updates');
  return picked;
}

const toGroup = (group: IAudienceList['crm_groups'][number]) => ({
  match: group.match,
  rules: group.rules.map(({ field, op, value, values }) => ({ field, op, value, values })),
});

const toPub = (doc: IAudienceList, memberCount: number) => ({
  id: String(doc._id),
  kind: kindOf(doc),
  mode: modeOf(doc),
  lead_types: doc.lead_types ?? [],
  crm_match: doc.crm_match ?? 'ALL',
  crm_groups: (doc.crm_groups ?? []).map(toGroup),
  members_synced_at: doc.members_synced_at?.toISOString() ?? null,
  name: doc.name,
  description: doc.description,
  owner: doc.owner,
  owner_user_id: doc.owner_user_id ? String(doc.owner_user_id) : null,
  filters: doc.filters.map((f) => ({
    field: f.field,
    op: f.op,
    value: f.value,
    values: f.values,
  })),
  search: doc.search,
  manual_member_count: manualIds(doc).length,
  excluded_member_count: excludedIds(doc).length,
  member_count: memberCount,
  created_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

function assertInput(input: AudienceListInput) {
  if (!input.name.trim()) throw bad('List name is required');
  if (!input.owner.trim()) throw bad('List owner is required');
}

/** The size shown beside a list among others: one that cannot be counted shows none, and is logged. */
const sizeInList = (doc: IAudienceList): Promise<number> =>
  sizeOf(doc).catch((error) => {
    logs.server.error('audienceList', 'size', { error, list_id: String(doc._id) });
    return 0;
  });

/** Counting is one query per list. The lists page is small (a page of 25), but
 * this is the thing to revisit first if it ever gets big. */
const withCounts = (docs: readonly IAudienceList[]) =>
  Promise.all(
    docs.map(async (doc) => toPub(doc, await sizeInList(doc)))
  );

/** The list, or a NOT_FOUND. `matchesUser` deliberately does not use it: a
 * list that no longer exists must match nobody there, not throw at an app
 * launch. */
async function loadList(id: string) {
  if (!Types.ObjectId.isValid(id)) throw notFound();
  const doc = await AudienceListModel.findById(id);
  if (!doc) throw notFound();
  return doc;
}

export const audienceListService = {
  /**
   * Who a list can be assigned to: everybody who can actually open this portal.
   * Derived from the same PORTAL_ROLE_REQUIREMENTS map the login gate uses (plus
   * SUPER_ADMIN, which passes every portal), so the picker cannot drift from
   * who really has access.
   */
  async ownerOptions() {
    const roles = [...PORTAL_ROLE_REQUIREMENTS.marketing, 'SUPER_ADMIN'];
    const users = await UserModel.find({
      'metadata.role_keys': { $in: roles },
      'metadata.deleted_at': null,
    })
      .select('profile.first_name profile.last_name auth.email metadata.role_keys')
      .sort({ 'profile.first_name': 1 });

    return users.map((u: any) => ({
      id: String(u._id),
      name: [u.profile.first_name, u.profile.last_name].filter(Boolean).join(' '),
      email: u.auth.email ?? '',
      is_admin: u.metadata.role_keys.includes('SUPER_ADMIN'),
    }));
  },

  /** Every saved list of these kinds, newest first — the audience dropdowns are
   * short lists, so they take the whole set rather than a page. */
  async list(kinds: readonly AudienceKind[] = ['IN_APP']) {
    const docs = await AudienceListModel.find(ofKinds(kinds)).sort({ created_at: -1 });
    return withCounts(docs);
  },

  /** What a list holds, or null when there is no such list. */
  async kindOf(id: string): Promise<AudienceKind | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await AudienceListModel.findById(id).select('kind').lean<{ kind?: AudienceKind | null }>();
    return doc ? (doc.kind ?? 'IN_APP') : null;
  },

  /**
   * Who is in a saved list right now. Recomputed on every send: a LIVE list
   * stores criteria, so a campaign built last month reaches this month's
   * matches. Refused on a list of CRM leads: there are no accounts in it.
   */
  async memberIds(id: string) {
    const doc = await loadList(id);
    assertInApp(doc);
    await grow(doc, true);
    return memberIdsOf(await membershipFilter(doc));
  },

  /** Every lead a CRM list holds now — what a campaign to it reads. */
  async leads(id: string) {
    return crmAudienceService.leads(await crmList(await loadList(id), true));
  },

  /**
   * Whether one person is in a saved list right now. A deleted list matches
   * nobody rather than everybody — an app popup aimed at a list that no longer
   * exists must go quiet, not go global.
   */
  async matchesUser(id: string, userId: string) {
    if (!Types.ObjectId.isValid(id)) return false;
    const doc = await AudienceListModel.findById(id);
    if (!doc || kindOf(doc) === 'CRM' || !Types.ObjectId.isValid(userId)) return false;
    if (modeOf(doc) === 'LIVE') {
      return audienceMatchesUser(toQueryInput(doc), userId, manualIds(doc), excludedIds(doc));
    }
    // Asked on every app launch, so one index read rather than the whole list.
    await grow(doc);
    const user = new Types.ObjectId(userId);
    if (await audienceMemberService.holds(doc._id, 'USER', user)) {
      return modeOf(doc) === 'FIXED' || !excludedIds(doc).some((out) => out.equals(user));
    }
    return modeOf(doc) === 'GROWING' && manualIds(doc).some((added) => added.equals(user));
  },

  async table(input?: TableQueryInput | null, kind: AudienceKind = 'IN_APP') {
    const { docs, total, page, page_size } = await runTableQuery<IAudienceList>(
      AudienceListModel,
      ofKinds([kind]),
      input,
      LIST_TABLE_CONFIG
    );
    return { rows: await withCounts(docs), total, page, page_size };
  },

  async get(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await AudienceListModel.findById(id);
    if (!doc) return null;
    return toPub(doc, await sizeOf(doc));
  },

  /**
   * Who is in one list right now — the criteria re-run, plus everyone added by
   * hand. The detail page reads this rather than the open audience table: the
   * union rule lives on the server, so the page cannot show a membership the
   * next campaign send disagrees with.
   */
  async membersTable(listId: string, input?: TableQueryInput | null) {
    const doc = await loadList(listId);
    assertInApp(doc);
    return audienceTablePage(await membershipFilter(doc), input);
  },

  /** The leads a CRM list holds now. */
  async crmMembersTable(listId: string, full: boolean, input?: TableQueryInput | null) {
    return crmAudienceService.membersTable(await crmList(await loadList(listId)), full, input);
  },

  /** How big a CRM list is, and how many of it can be written to. */
  async crmCounts(listId: string) {
    return crmAudienceService.counts(await crmList(await loadList(listId)));
  },

  /**
   * Who the Add-user picker may offer: the whole audience MINUS whoever this
   * list already holds. Derived from the same membership filter the members
   * page renders, so the picker cannot offer somebody the list already has —
   * which is exactly what listing the open audience did.
   */
  async candidatesTable(listId: string, input?: TableQueryInput | null) {
    const doc = await loadList(listId);
    assertInApp(doc);
    return audienceTablePage(notInAudience(await membershipFilter(doc)), input);
  },

  async create(input: AudienceListInput, createdBy?: string | null) {
    assertInput(input);
    const doc = await AudienceListModel.create({
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      owner: input.owner.trim(),
      owner_user_id: toObjectId(input.owner_user_id),
      filters: input.filters ?? [],
      search: cleanSearch(input.search),
      mode: cleanMode(input.mode),
      created_by: toObjectId(createdBy),
    });
    if (modeOf(doc) !== 'LIVE') await storeMatches(doc);
    return toPub(doc, await sizeOf(doc));
  },

  /**
   * A FIXED in-app list of exactly these accounts, picked by another desk (the
   * Engagement console sends its partners to Marketing this way). It carries no
   * criteria: its members are stored here, once, and a FIXED list reads only
   * its stored members, so nobody else can ever join it.
   */
  async createFixedFromUsers(
    input: Pick<AudienceListInput, 'name' | 'description' | 'owner' | 'owner_user_id'>,
    userIds: readonly string[],
    createdBy?: string | null
  ) {
    assertInput({ ...input, filters: [], search: '', mode: 'FIXED' });
    const candidates = userIds.filter((raw) => Types.ObjectId.isValid(raw)).map((raw) => new Types.ObjectId(raw));
    const users = candidates.length
      ? await UserModel.find({ _id: { $in: candidates }, 'metadata.deleted_at': null }).select('_id').lean<{ _id: Types.ObjectId }[]>()
      : [];
    if (users.length === 0) throw bad('None of those accounts exist any more');
    const doc = await AudienceListModel.create({
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      owner: input.owner.trim(),
      owner_user_id: toObjectId(input.owner_user_id),
      filters: [],
      search: '',
      mode: 'FIXED',
      created_by: toObjectId(createdBy),
    });
    await audienceMemberService.add(
      doc._id,
      users.map((user) => ({ entity_type: 'USER' as const, entity_id: user._id }))
    );
    const synced = new Date();
    await AudienceListModel.updateOne({ _id: doc._id }, { $set: { members_synced_at: synced } }, { timestamps: false });
    doc.members_synced_at = synced;
    return toPub(doc, users.length);
  },

  /** Save a list of CRM leads. */
  async createCrm(input: CrmAudienceListInput, createdBy?: string | null) {
    assertInput(input);
    const mode = cleanMode(input.mode);
    const definition = await crmAudienceService.clean(input.definition);
    const doc = await AudienceListModel.create({
      kind: 'CRM',
      mode,
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      owner: input.owner.trim(),
      owner_user_id: toObjectId(input.owner_user_id),
      lead_types: definition.lead_types,
      search: definition.search,
      crm_match: definition.match,
      crm_groups: definition.groups,
      created_by: toObjectId(createdBy),
    });
    if (mode !== 'LIVE') await storeMatches(doc);
    return toPub(doc, await sizeOf(doc));
  },

  /**
   * A FIXED copy of a list: whoever it holds at this moment, hand-picked people
   * included and removed ones left out. It keeps the filters as the record of
   * how it was built; nothing re-runs them.
   */
  async duplicateAsFixed(id: string, name: string, createdBy?: string | null) {
    const source = await loadList(id);
    const title = name.trim();
    if (!title) throw bad('List name is required');
    await grow(source, true);
    const members: MemberRef[] =
      kindOf(source) === 'CRM'
        ? await crmAudienceService.members(source)
        : (await memberIdsOf(await membershipFilter(source))).map((entity_id) => ({ entity_type: 'USER' as const, entity_id }));
    const copy = await AudienceListModel.create({
      kind: kindOf(source),
      mode: 'FIXED',
      name: title,
      description: source.description,
      owner: source.owner,
      owner_user_id: source.owner_user_id,
      filters: source.filters,
      search: source.search,
      lead_types: source.lead_types,
      crm_match: source.crm_match,
      crm_groups: source.crm_groups,
      members_synced_at: new Date(),
      created_by: toObjectId(createdBy),
    });
    await audienceMemberService.add(copy._id, members);
    return toPub(copy, await sizeOf(copy));
  },

  /** Say on every list saved before kinds and modes what it always was, so both can be filtered by. Idempotent. */
  async backfill(): Promise<void> {
    await AudienceListModel.updateMany({ kind: { $exists: false } }, { $set: { kind: 'IN_APP' } }, { timestamps: false });
    await AudienceListModel.updateMany({ mode: { $exists: false } }, { $set: { mode: 'LIVE' } }, { timestamps: false });
  },

  /** Add every GROWING list's new matches — the hourly job behind a list nobody opens. How many grew. */
  async growAll(): Promise<number> {
    const docs = await AudienceListModel.find({ mode: 'GROWING' });
    let grown = 0;
    await inSequence(docs, async (doc) => {
      try {
        await storeMatches(doc);
        grown += 1;
      } catch (error) {
        logs.server.error('audienceList', 'grow', { error, list_id: String(doc._id) });
      }
    });
    return grown;
  },

  /**
   * Add hand-picked people to a list. Ids that are malformed, unknown or belong
   * to a closed account are dropped before the write — a send list must never
   * carry an id that resolves to nobody — and `$addToSet` makes adding the same
   * person twice a no-op rather than a duplicate row.
   *
   * The same write LIFTS a previous removal: somebody taken out by hand is
   * offered by the picker again, so adding them back has to clear the
   * exclusion, or the list would accept the add and still not hold them.
   */
  async addMembers(id: string, userIds: string[]) {
    const list = await loadList(id);
    assertInApp(list);
    assertChangeable(list);
    const candidates = userIds.filter((raw) => Types.ObjectId.isValid(raw));
    if (candidates.length === 0) throw bad('Select at least one person to add');

    const users = await UserModel.find({
      _id: { $in: candidates.map((raw) => new Types.ObjectId(raw)) },
      'metadata.deleted_at': null,
    }).select('_id');
    if (users.length === 0) throw bad('None of those accounts exist any more');

    const ids = users.map((u: any) => u._id);
    const doc = await AudienceListModel.findByIdAndUpdate(
      id,
      { $addToSet: { manual_user_ids: { $each: ids } }, $pull: { excluded_user_ids: { $in: ids } } },
      { new: true }
    );
    if (!doc) throw notFound();
    return toPub(doc, await sizeOf(doc));
  },

  /**
   * Take one person out of a list.
   *
   * Both halves of the membership have to be written, because a list can hold
   * somebody either way: `$pull` drops a hand-picked person, and the exclusion
   * covers the criteria, which re-run on every read and would otherwise put a
   * matching person straight back. Doing only one of the two is the bug this
   * pair exists to prevent.
   *
   * Removing somebody the list never held is left as a success: the caller
   * asked for them to be out, and they are.
   */
  async removeMember(id: string, userId: string) {
    const list = await loadList(id);
    if (!Types.ObjectId.isValid(userId)) throw bad('That is not a person we can remove');
    assertInApp(list);
    assertChangeable(list);

    const memberId = new Types.ObjectId(userId);
    const doc = await AudienceListModel.findByIdAndUpdate(
      id,
      { $pull: { manual_user_ids: memberId }, $addToSet: { excluded_user_ids: memberId } },
      { new: true }
    );
    if (!doc) throw notFound();
    return toPub(doc, await sizeOf(doc));
  },

  async remove(id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const deleted = await AudienceListModel.findByIdAndDelete(id);
    if (!deleted) throw notFound();
    await audienceMemberService.clear(deleted._id);
    await AudienceContactModel.deleteMany({ list_id: deleted._id });
    return true;
  },
};
