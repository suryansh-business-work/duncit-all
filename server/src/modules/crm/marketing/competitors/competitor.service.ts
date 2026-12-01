import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { inSequence } from '@utils/in-sequence';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { escapeRegExp } from '@utils/regex';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { SocialAccountModel } from '../social/social.model';
import { parseLink, sourceKey, type ParsedLink } from './competitor.links';
import { unindexBusiness, unindexCompetitor } from './competitor.intel';
import {
  CompetitorBusinessModel,
  CompetitorItemModel,
  CompetitorModel,
  CompetitorSnapshotModel,
  CompetitorSourceModel,
  type CompetitorBusinessDoc,
  type CompetitorDoc,
  type CompetitorItemDoc,
  type CompetitorSourceDoc,
} from './competitor.model';
import { CompetitorAnalysisModel, CompetitorCandidateModel, CompetitorScoreModel, CompetitorSearchModel, CompetitorSuggestionModel } from './competitor.results.model';
import { refreshScoresOf } from './competitor.scoring';
import { WEIGHTS_SCHEMA } from './competitor.settings';
import { addSourceIfNew } from './competitor.sync';
import { COMPETITOR_STATUSES, LIMITS, SOURCE_KINDS, type SourceOwner } from './competitor.types';
import { checked } from './competitor.validate';
import { businessView, competitorView, itemView, sourceView } from './competitor.view';

/** The businesses, the competitors and the places each shows up: what people add, change and take off. */

const refuse = (message: string, code = 'BAD_USER_INPUT'): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const trimmedList = (max: number, items: number) => z.array(z.string().trim().min(1).max(max)).max(items).transform((list) => [...new Set(list)]);

const BUSINESS = z.object({
  name: z.string().trim().min(LIMITS.name.min).max(LIMITS.name.max),
  description: z.string().trim().max(LIMITS.description).default(''),
  keywords: trimmedList(LIMITS.keyword, LIMITS.keywords).default([]),
  cities: trimmedList(LIMITS.city, LIMITS.cities).default([]),
  weights: WEIGHTS_SCHEMA.nullish(),
  is_active: z.boolean().default(true),
});

const COMPETITOR = z.object({
  name: z.string().trim().min(LIMITS.name.min).max(LIMITS.name.max),
  description: z.string().trim().max(LIMITS.description).default(''),
  notes: z.string().trim().max(LIMITS.notes).default(''),
  city: z.string().trim().max(LIMITS.city).default(''),
  business_ids: z.array(z.string().trim().min(1)).min(1).max(LIMITS.businesses),
  status: z.enum(COMPETITOR_STATUSES).default('ACTIVE'),
  links: z.array(z.string().trim().min(1).max(LIMITS.link)).max(LIMITS.sources).default([]),
});

const SOURCE = z.object({
  competitor_id: z.string().nullish(),
  business_id: z.string().nullish(),
  link: z.string().trim().max(LIMITS.link).default(''),
  kind: z.enum(SOURCE_KINDS).nullish(),
  label: z.string().trim().max(LIMITS.label).default(''),
  whatsapp_group_jid: z.string().trim().max(120).nullish(),
  social_account_id: z.string().trim().max(60).nullish(),
});

const cleaned = (input: unknown): Record<string, unknown> =>
  Object.fromEntries(Object.entries((input ?? {}) as Record<string, unknown>).filter(([, value]) => value !== null && value !== undefined));

async function businessDoc(id: string): Promise<CompetitorBusinessDoc> {
  const doc = isValidObjectId(id) ? await CompetitorBusinessModel.findById(id).lean<CompetitorBusinessDoc>() : null;
  return doc ?? refuse('This business is no longer here.', 'NOT_FOUND');
}

async function competitorDoc(id: string): Promise<CompetitorDoc> {
  const doc = isValidObjectId(id) ? await CompetitorModel.findById(id).lean<CompetitorDoc>() : null;
  return doc ?? refuse('This competitor is no longer here.', 'NOT_FOUND');
}

/** The unique name index answers a second save of the same name in words. */
async function namedOnce<T>(what: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (error) {
    if (isDuplicateKeyError(error)) return refuse(`There is already a ${what} with this name.`, 'CONFLICT');
    throw error;
  }
}

/** A partial schema still fills in its defaults; only what was given is changed. */
const onlyGiven = (value: object, asked: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(value).filter(([key]) => Object.hasOwn(asked, key)));

async function checkRoom(): Promise<void> {
  const tracked = await CompetitorModel.countDocuments({ status: { $ne: 'ARCHIVED' } });
  if (tracked >= LIMITS.competitors) refuse(`Up to ${LIMITS.competitors} competitors can be tracked.`);
}

async function checkBusinesses(ids: readonly string[]): Promise<void> {
  const valid = ids.filter((id) => isValidObjectId(id));
  const found = await CompetitorBusinessModel.countDocuments({ _id: { $in: valid } });
  if (found !== new Set(ids).size) refuse('Pick businesses from the list.');
}

export const COMPETITOR_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description', 'city', 'context.summary'],
  sortFields: { name: 'name', status: 'status', last_score: 'last_score', source_count: 'source_count', last_synced_at: 'last_synced_at', created_at: 'created_at' },
  filterFields: {
    status: { type: 'enum' },
    origin: { type: 'enum' },
    city: { type: 'string' },
    last_score: { type: 'number' },
    source_count: { type: 'number' },
    last_synced_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { last_score: -1, name: 1 },
};

export const ITEM_TABLE: TableEntityConfig = {
  searchFields: ['title', 'text', 'hashtags'],
  sortFields: { published_at: 'published_at', likes: 'likes', comments: 'comments', views: 'views', first_seen_at: 'first_seen_at', source_kind: 'source_kind' },
  filterFields: {
    source_kind: { type: 'enum' },
    kind: { type: 'enum' },
    owner: { type: 'enum' },
    published_at: { type: 'date' },
    likes: { type: 'number' },
    comments: { type: 'number' },
    views: { type: 'number' },
  },
  defaultSort: { published_at: -1 },
};

/** A link a person gave, read; a refusal says what would have worked. */
function readLink(link: string, kind: ParsedLink['kind'] | null | undefined): ParsedLink {
  if (!link) return refuse('Paste a link, or pick a network and type the account’s name.');
  return parseLink(link, kind ?? null) ?? refuse('That is not a link Duncit can read. Paste the full address, or pick the network and type the account’s name.');
}

async function whatsappLink(jid: string): Promise<ParsedLink & { label: string }> {
  const group = await WaGroupModel.findOne({ connection_key: 'default', group_jid: jid }).select('name').lean();
  if (!group) return refuse('Pick a WhatsApp group one of the linked numbers is in.');
  return { kind: 'WHATSAPP_GROUP', handle: jid, url: '', label: group.name ?? '' };
}

interface OwnAccount {
  link: ParsedLink;
  label: string;
}

async function ownAccount(id: string): Promise<OwnAccount> {
  const account = isValidObjectId(id) ? await SocialAccountModel.findById(id).select('platform external_id handle name profile_url').lean() : null;
  if (!account) return refuse('Pick one of the accounts connected in Social Accounts.');
  // YouTube is read by its channel id; the others by the name in their address.
  const named = account.platform === 'YOUTUBE' ? account.external_id : (account.handle ?? '').replace(/^@/, '');
  const handle = named || String(account._id);
  return { link: { kind: account.platform, handle, url: account.profile_url ?? '' }, label: account.name ?? '' };
}

interface NewSource {
  owner: SourceOwner;
  owner_id: string;
  link: ParsedLink;
  label: string;
  social_account_id: string;
  created_by: string;
}

/** A place added by a person: one that was taken off comes back, one that is there already says so. */
async function createSource(input: NewSource): Promise<CompetitorSourceDoc> {
  const key = sourceKey(input.link);
  const where = { owner: input.owner, owner_id: input.owner_id, key };
  const set = {
    kind: input.link.kind,
    url: input.link.url,
    handle: input.link.handle,
    label: input.label,
    social_account_id: input.social_account_id,
    origin: 'MANUAL',
    is_active: true,
    removed_at: null,
    next_sync_at: new Date(),
  };
  const existing = await CompetitorSourceModel.findOne(where).lean<CompetitorSourceDoc>();
  if (existing && !existing.removed_at) return refuse('This account or link is already on the list.', 'CONFLICT');
  const count = await CompetitorSourceModel.countDocuments({ owner: input.owner, owner_id: input.owner_id, removed_at: null });
  if (count >= LIMITS.sources) refuse(`Up to ${LIMITS.sources} accounts and links can be tracked here.`);
  const doc = await CompetitorSourceModel.findOneAndUpdate(where, { $set: set, $setOnInsert: { created_by: input.created_by } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean<CompetitorSourceDoc>();
  return doc ?? refuse('The account could not be saved. Try again.');
}

const countSources = async (competitorId: string): Promise<void> => {
  const source_count = await CompetitorSourceModel.countDocuments({ owner: 'COMPETITOR', owner_id: competitorId, removed_at: null });
  await CompetitorModel.updateOne({ _id: competitorId }, { $set: { source_count } });
};

/** Everything kept of a subject, when it is deleted. */
async function dropSubject(owner: SourceOwner, ownerId: string): Promise<void> {
  const mine = { owner, owner_id: ownerId };
  await Promise.all([
    CompetitorSourceModel.deleteMany(mine),
    CompetitorSnapshotModel.deleteMany(mine),
    CompetitorItemModel.deleteMany(mine),
    CompetitorScoreModel.deleteMany(mine),
  ]);
}

async function sourceDoc(id: string): Promise<CompetitorSourceDoc> {
  const doc = isValidObjectId(id) ? await CompetitorSourceModel.findOne({ _id: id, removed_at: null }).lean<CompetitorSourceDoc>() : null;
  return doc ?? refuse('This account or link is no longer here.', 'NOT_FOUND');
}

const LIST_LIMIT = 50;

export const competitorService = {
  async businesses() {
    const docs = await CompetitorBusinessModel.find().sort({ is_active: -1, name: 1 }).lean<CompetitorBusinessDoc[]>();
    return docs.map(businessView);
  },

  async saveBusiness(id: string | null | undefined, input: unknown, userId: string) {
    const asked = cleaned(input);
    if (id) {
      await businessDoc(id);
      const given = onlyGiven(await checked(BUSINESS.partial(), asked), asked);
      // Null weights follow Settings again; weights left out stay.
      if ((input as { weights?: unknown } | null)?.weights === null) given.weights = null;
      const doc = await namedOnce('business', () => CompetitorBusinessModel.findByIdAndUpdate(id, { $set: { ...given, updated_by: userId } }, { new: true }).lean<CompetitorBusinessDoc>());
      await refreshScoresOf([id]);
      return businessView(doc ?? (await businessDoc(id)));
    }
    const value = await checked(BUSINESS, asked);
    const set = { ...value, weights: value.weights ?? null, updated_by: userId };
    if ((await CompetitorBusinessModel.countDocuments()) >= LIMITS.businesses) refuse(`Up to ${LIMITS.businesses} businesses can be kept.`);
    const doc = await namedOnce('business', () => CompetitorBusinessModel.create({ ...set, created_by: userId }));
    return businessView(doc.toObject() as CompetitorBusinessDoc);
  },

  /** Refused while a competitor is only in this business: it would be tracked nowhere. */
  async removeBusiness(id: string): Promise<boolean> {
    await businessDoc(id);
    const only = await CompetitorModel.countDocuments({ business_ids: [id] });
    if (only > 0) refuse('Some competitors are only in this business. Move them to another business or delete them first.', 'CONFLICT');
    await CompetitorModel.updateMany({ business_ids: id }, { $pull: { business_ids: id } });
    await dropSubject('OWN', id);
    await Promise.all([
      CompetitorScoreModel.deleteMany({ business_id: id }),
      CompetitorAnalysisModel.deleteMany({ business_id: id }),
      CompetitorSuggestionModel.deleteMany({ business_id: id }),
      CompetitorCandidateModel.deleteMany({ business_id: id }),
      CompetitorSearchModel.deleteMany({ business_id: id }),
      CompetitorBusinessModel.deleteOne({ _id: id }),
    ]);
    await unindexBusiness(id);
    return true;
  },

  async table(query?: TableQueryInput | null, businessId?: string | null) {
    const base = { ...(businessId ? { business_ids: businessId } : {}), status: { $ne: 'ARCHIVED' } };
    const wantsArchived = (query?.filters ?? []).some((filter) => filter.field === 'status');
    const { docs, total, page, page_size } = await runTableQuery<CompetitorDoc>(CompetitorModel, wantsArchived ? { ...base, status: { $exists: true } } : base, query, COMPETITOR_TABLE);
    return { rows: docs.map(competitorView), total, page, page_size };
  },

  async create(input: unknown, userId: string) {
    const { links, ...value } = await checked(COMPETITOR, cleaned(input));
    await checkBusinesses(value.business_ids);
    // Read before anything is saved, so a mistyped link refuses the whole form and not half of it.
    const parsed = links.map((link) => readLink(link, null));
    if (value.status !== 'ARCHIVED') await checkRoom();
    const doc = await namedOnce('competitor', () => CompetitorModel.create({ ...value, created_by: userId, updated_by: userId }));
    const id = String(doc._id);
    await inSequence(parsed, (link) => addSourceIfNew({ owner: 'COMPETITOR', id }, link, { origin: 'MANUAL', created_by: userId }));
    await countSources(id);
    return competitorView(await competitorDoc(id));
  },

  async update(id: string, input: unknown, userId: string) {
    const before = await competitorDoc(id);
    const asked = cleaned(input);
    const value = await checked(COMPETITOR.omit({ links: true }).partial(), asked);
    const given = onlyGiven(value, asked);
    if (value.business_ids) await checkBusinesses(value.business_ids);
    if (before.status === 'ARCHIVED' && given.status && given.status !== 'ARCHIVED') await checkRoom();
    await namedOnce('competitor', () => CompetitorModel.updateOne({ _id: id }, { $set: { ...given, updated_by: userId } }));
    const after = await competitorDoc(id);
    if (after.status === 'ARCHIVED') await unindexCompetitor(id);
    await refreshScoresOf([...(before.business_ids ?? []), ...(after.business_ids ?? [])]);
    return competitorView(after);
  },

  async remove(id: string): Promise<boolean> {
    const doc = await competitorDoc(id);
    await dropSubject('COMPETITOR', id);
    await CompetitorSuggestionModel.updateMany({ competitor_ids: id }, { $pull: { competitor_ids: id } });
    await CompetitorCandidateModel.updateMany({ competitor_id: id }, { $set: { competitor_id: '', status: 'DISMISSED' } });
    await CompetitorModel.deleteOne({ _id: id });
    await unindexCompetitor(id);
    await refreshScoresOf(doc.business_ids ?? []);
    return true;
  },

  async sources(owner: SourceOwner, ownerId: string) {
    const docs = await CompetitorSourceModel.find({ owner, owner_id: ownerId, removed_at: null }).sort({ kind: 1, created_at: 1 }).lean<CompetitorSourceDoc[]>();
    return docs.map(sourceView);
  },

  async addSource(input: unknown, userId: string) {
    const value = await checked(SOURCE, cleaned(input));
    if (Boolean(value.competitor_id) === Boolean(value.business_id)) refuse('Say whose account this is: a competitor’s, or one of our businesses’.');
    const owner: SourceOwner = value.competitor_id ? 'COMPETITOR' : 'OWN';
    const owner_id = value.competitor_id ? String((await competitorDoc(value.competitor_id))._id) : String((await businessDoc(value.business_id ?? ''))._id);
    const base = { owner, owner_id, created_by: userId, social_account_id: '', label: value.label };
    if (value.social_account_id) {
      if (owner === 'COMPETITOR') refuse('A connected account is ours, so it belongs to one of our businesses.');
      const { link, label } = await ownAccount(value.social_account_id);
      return sourceView(await createSource({ ...base, link, label: value.label || label, social_account_id: value.social_account_id }));
    }
    if (value.whatsapp_group_jid) {
      const { label, ...link } = await whatsappLink(value.whatsapp_group_jid);
      const saved = await createSource({ ...base, link, label: value.label || label });
      if (owner === 'COMPETITOR') await countSources(owner_id);
      return sourceView(saved);
    }
    const saved = await createSource({ ...base, link: readLink(value.link, value.kind) });
    if (owner === 'COMPETITOR') await countSources(owner_id);
    return sourceView(saved);
  },

  async updateSource(id: string, input: { label?: string | null; is_active?: boolean | null }) {
    await sourceDoc(id);
    const set: Record<string, unknown> = {};
    if (typeof input.label === 'string') set.label = input.label.trim().slice(0, LIMITS.label);
    if (typeof input.is_active === 'boolean') {
      set.is_active = input.is_active;
      if (input.is_active) set.next_sync_at = new Date();
    }
    await CompetitorSourceModel.updateOne({ _id: id }, { $set: set });
    return sourceView(await sourceDoc(id));
  },

  /** The row is kept as taken off, with nothing it read, so a sync does not find it and bring it back. */
  async removeSource(id: string): Promise<boolean> {
    const doc = await sourceDoc(id);
    await Promise.all([CompetitorItemModel.deleteMany({ source_id: id }), CompetitorSnapshotModel.deleteMany({ source_id: id })]);
    await CompetitorSourceModel.updateOne({ _id: id }, { $set: { removed_at: new Date(), is_active: false, metrics: {}, profile: {}, facts: {}, last_synced_at: null, status: 'NEW', message: '' } });
    if (doc.owner === 'COMPETITOR') {
      await countSources(doc.owner_id);
      await refreshScoresOf((await competitorDoc(doc.owner_id)).business_ids ?? []);
    } else {
      await refreshScoresOf([doc.owner_id]);
    }
    return true;
  },

  async items(query: TableQueryInput | null | undefined, scope: { competitor_id?: string | null; business_id?: string | null }) {
    const base = await itemScope(scope);
    const { docs, total, page, page_size } = await runTableQuery<CompetitorItemDoc>(CompetitorItemModel, base, query, ITEM_TABLE);
    const names = await ownerNames(docs);
    return { rows: docs.map((doc) => itemView(doc, names.get(`${doc.owner}:${doc.owner_id}`) ?? '')), total, page, page_size };
  },

  /** WhatsApp groups the linked numbers are in, for the group picker. */
  async whatsappGroups(search?: string | null) {
    const name = (search ?? '').trim();
    const docs = await WaGroupModel.find({ connection_key: 'default', ...(name ? { name: new RegExp(escapeRegExp(name), 'i') } : {}) })
      .sort({ members_count: -1 })
      .limit(LIST_LIMIT)
      .select('group_jid name members_count')
      .lean();
    return docs.map((doc) => ({ jid: doc.group_jid, name: doc.name || doc.group_jid, members: doc.members_count ?? 0 }));
  },

  /** Our own connected accounts, for a business's own side. */
  async ownAccounts() {
    const docs = await SocialAccountModel.find().sort({ platform: 1, name: 1 }).select('platform name handle followers').lean();
    return docs.map((doc) => ({ id: String(doc._id), platform: doc.platform, name: doc.name ?? '', handle: doc.handle ?? '', followers: doc.followers ?? 0 }));
  },

  business: businessDoc,
  competitor: competitorDoc,
};

/** One competitor's items, or everyone's in a business: its competitors' and our own. */
async function itemScope(scope: { competitor_id?: string | null; business_id?: string | null }): Promise<Record<string, unknown>> {
  if (scope.competitor_id) return { owner: 'COMPETITOR', owner_id: scope.competitor_id };
  if (!scope.business_id) return {};
  const ids = (await CompetitorModel.find({ business_ids: scope.business_id, status: 'ACTIVE' }).select('_id').lean()).map(({ _id }) => String(_id));
  return {
    $or: [
      { owner: 'OWN', owner_id: scope.business_id },
      { owner: 'COMPETITOR', owner_id: { $in: ids } },
    ],
  };
}

/** Who each item is from, by `OWNER:id`. */
async function ownerNames(docs: readonly CompetitorItemDoc[]): Promise<Map<string, string>> {
  const idsOf = (owner: SourceOwner) => [...new Set(docs.filter((doc) => doc.owner === owner).map((doc) => doc.owner_id))].filter((id) => isValidObjectId(id));
  const [competitors, businesses] = await Promise.all([
    CompetitorModel.find({ _id: { $in: idsOf('COMPETITOR') } }).select('name').lean(),
    CompetitorBusinessModel.find({ _id: { $in: idsOf('OWN') } }).select('name').lean(),
  ]);
  return new Map([
    ...competitors.map(({ _id, name }) => [`COMPETITOR:${String(_id)}`, name] as const),
    ...businesses.map(({ _id, name }) => [`OWN:${String(_id)}`, name] as const),
  ]);
}
