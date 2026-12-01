import { isValidObjectId, type Model } from 'mongoose';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { notFound, refused, versionConflict, type WxIssues } from './wx.errors';
import { forgetLive } from './wx.live';
import { changesOf, writeLog } from './wx.log';
import { WxStatModel, WxVersionModel, type WxRecord, type WxVersionDoc } from './wx.models';
import { textOf } from './wx.registry';
import { statusOf, type LiveWindow } from './wx.schedule';
import type { WxActor, WxComponent, WxKind, WxSite, WxState } from './wx.types';

/**
 * The lifecycle campaigns and occasions share: versions, the working copy and
 * the live copy, and what may follow what. Each system passes its own
 * collection and rules; their records never meet here.
 */

export interface BaseContent {
  name: string;
  description: string;
  sites: WxSite[];
  components: WxComponent[];
}

export interface RecordKind<C extends BaseContent> {
  kind: WxKind;
  /** "website campaign", for the messages people read. */
  what: string;
  model: Model<WxRecord<C>>;
  /** A campaign's objective, or an occasion's type. */
  subject: (content: C) => string;
  /** The windows the content shows in, once it is live. */
  windows: (content: C, live: readonly LiveWindow[], now: Date) => LiveWindow[];
  /** Everything visitors must not see: checked before each publish. */
  checkPublish: (record: WxRecord<C>, content: C, issues: WxIssues) => Promise<void>;
}

/** The newest versions of a record that are kept, besides the published ones. */
export const KEPT_VERSIONS = 50;

const idOf = (record: { _id: unknown }): string => String(record._id);

export async function findRecord<C extends BaseContent>(of: RecordKind<C>, id: string): Promise<WxRecord<C>> {
  const record = isValidObjectId(id) ? await of.model.findById(id).lean<WxRecord<C>>() : null;
  if (!record) throw notFound(of.what);
  return record;
}

const slugOf = (content: BaseContent): string => textOf(content.components.find((component) => component.enabled && component.placement === 'PAGE')?.values.page_slug);

function listFields<C extends BaseContent>(of: RecordKind<C>, content: C) {
  return {
    name: content.name,
    description: content.description,
    sites: content.sites,
    component_types: [...new Set(content.components.map((component) => component.type))],
    subject: of.subject(content),
  };
}

async function keepVersion<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, note: string, actor: WxActor): Promise<void> {
  const entity_id = idOf(record);
  const published = record.live_version === record.version;
  await WxVersionModel.updateOne(
    { entity_id, version: record.version },
    { $set: { kind: of.kind, name: record.name, content: record.content, note, published, saved_by: actor.id, saved_at: new Date() } },
    { upsert: true }
  );
  await WxVersionModel.deleteMany({ entity_id, published: false, version: { $lte: record.version - KEPT_VERSIONS } });
}

async function note<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, action: string, actor: WxActor, before: object, after: object): Promise<void> {
  const changed = changesOf(before, after);
  await writeLog({
    kind: of.kind,
    entity_id: idOf(record),
    entity_name: record.name,
    action,
    actor,
    sites: record.sites,
    status: statusOf(record, new Date()),
    version: record.version,
    ...changed,
  });
}

export async function createRecord<C extends BaseContent>(of: RecordKind<C>, content: C, actor: WxActor, clientKey: string | null, action = 'CREATED'): Promise<WxRecord<C>> {
  const mine = { created_by: actor.id, client_key: clientKey };
  if (clientKey) {
    const already = await of.model.findOne(mine).lean<WxRecord<C>>();
    if (already) return already;
  }
  try {
    const created = await of.model.create({ ...listFields(of, content), ...mine, content, updated_by: actor.id });
    const record = created.toObject() as WxRecord<C>;
    await keepVersion(of, record, action, actor);
    await note(of, record, action, actor, {}, content);
    return record;
  } catch (error) {
    // The same retry key arrived twice at once: the first one made the record.
    const winner = clientKey && isDuplicateKeyError(error) ? await of.model.findOne(mine).lean<WxRecord<C>>() : null;
    if (winner) return winner;
    throw error;
  }
}

interface Change<C> {
  content?: C;
  live?: C | null;
  state?: WxState;
  enabled?: boolean;
  live_version?: number | null;
  live_windows?: LiveWindow[];
  live_slug?: string;
  published_at?: Date;
}

/** Writes only when nobody else saved since `expected`, and never over an archived record. */
async function write<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, expected: number, change: Change<C>, actor: WxActor): Promise<WxRecord<C>> {
  if (record.version !== expected) throw versionConflict(of.what, expected, record.version);
  const listed = change.content ? { ...listFields(of, change.content), version: expected + 1 } : {};
  const saved = await of.model
    .findOneAndUpdate({ _id: record._id, version: expected, state: record.state }, { $set: { ...change, ...listed, updated_by: actor.id } }, { new: true })
    .lean<WxRecord<C>>();
  if (!saved) {
    const now = await findRecord(of, idOf(record));
    throw versionConflict(of.what, expected, now.version);
  }
  forgetLive();
  return saved;
}

function refuseArchived<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>): void {
  if (record.state === 'ARCHIVED') throw refused(`This ${of.what} is archived. Duplicate it to use it again.`);
}

/** Saves the working copy; what visitors see does not change. */
export async function saveRecord<C extends BaseContent>(of: RecordKind<C>, id: string, expected: number, content: C, actor: WxActor): Promise<WxRecord<C>> {
  const record = await findRecord(of, id);
  refuseArchived(of, record);
  const saved = await write(of, record, expected, { content }, actor);
  await keepVersion(of, saved, 'SAVED', actor);
  await note(of, saved, 'UPDATED', actor, record.content, content);
  return saved;
}

function liveChange<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, content: C, version: number): Change<C> {
  const now = new Date();
  const running = record.state === 'LIVE' ? record.live_windows : [];
  return {
    live: content,
    state: 'LIVE',
    live_version: version,
    live_windows: of.windows(content, running, now),
    live_slug: slugOf(content),
    published_at: now,
  };
}

/** Puts the working copy on the websites. The caller has checked it. */
export async function publishRecord<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, expected: number, actor: WxActor): Promise<WxRecord<C>> {
  refuseArchived(of, record);
  const saved = await write(of, record, expected, liveChange(of, record, record.content, record.version), actor);
  await keepVersion(of, saved, 'PUBLISHED', actor);
  await note(of, saved, 'PUBLISHED', actor, record.live ?? {}, record.content);
  return saved;
}

const MOVES: Readonly<Record<'PAUSED' | 'RESUMED' | 'ARCHIVED', { from: readonly WxState[]; to: WxState; must: string }>> = {
  PAUSED: { from: ['LIVE'], to: 'PAUSED', must: 'Only something that is published can be paused.' },
  RESUMED: { from: ['PAUSED'], to: 'LIVE', must: 'Only something that is paused can be resumed.' },
  ARCHIVED: { from: ['DRAFT', 'LIVE', 'PAUSED'], to: 'ARCHIVED', must: 'It is archived already.' },
};

export async function moveRecord<C extends BaseContent>(of: RecordKind<C>, id: string, expected: number, action: keyof typeof MOVES, actor: WxActor): Promise<WxRecord<C>> {
  const record = await findRecord(of, id);
  const move = MOVES[action];
  if (!move.from.includes(record.state)) throw refused(move.must);
  const saved = await write(of, record, expected, { state: move.to }, actor);
  await note(of, saved, action, actor, { state: record.state }, { state: saved.state });
  return saved;
}

/** Off takes it off the websites and keeps its dates. */
export async function enableRecord<C extends BaseContent>(of: RecordKind<C>, id: string, expected: number, enabled: boolean, actor: WxActor): Promise<WxRecord<C>> {
  const record = await findRecord(of, id);
  refuseArchived(of, record);
  const saved = await write(of, record, expected, { enabled }, actor);
  await note(of, saved, enabled ? 'ENABLED' : 'DISABLED', actor, { enabled: record.enabled }, { enabled });
  return saved;
}

/** Brings content back as the working copy; a running record goes live with it, held to the same checks. */
export async function restoreRecord<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, expected: number, content: C, toVersion: number, issues: WxIssues, actor: WxActor): Promise<WxRecord<C>> {
  refuseArchived(of, record);
  const running = record.state === 'LIVE';
  if (running) {
    await of.checkPublish(record, content, issues);
    issues.refuseAny();
  }
  const change: Change<C> = running ? { content, ...liveChange(of, record, content, expected + 1) } : { content };
  const saved = await write(of, record, expected, change, actor);
  await keepVersion(of, saved, `ROLLED_BACK_TO_${toVersion}`, actor);
  await note(of, saved, 'ROLLED_BACK', actor, record.content, content);
  return saved;
}

/** One value changed in the working copy and, while it runs, in the live copy at once. */
export async function amendRecord<C extends BaseContent>(of: RecordKind<C>, record: WxRecord<C>, expected: number, amend: (content: C) => C, action: string, actor: WxActor): Promise<WxRecord<C>> {
  refuseArchived(of, record);
  const content = amend(record.content);
  const clean = record.live_version === record.version;
  const saved = await write(of, record, expected, { content, live: record.live ? amend(record.live) : null, live_version: clean ? expected + 1 : record.live_version }, actor);
  await keepVersion(of, saved, action, actor);
  await note(of, saved, action, actor, record.content, content);
  return saved;
}

export async function hasHistory(id: string, publishedAt: Date | null): Promise<boolean> {
  return publishedAt !== null || Boolean(await WxStatModel.exists({ entity_id: id }));
}

/** Only a draft nobody outside ever saw goes for good; the rest is archived, with its figures. */
export async function deleteDraft<C extends BaseContent>(of: RecordKind<C>, id: string, actor: WxActor): Promise<true> {
  const record = await findRecord(of, id);
  if (record.state !== 'DRAFT' || (await hasHistory(id, record.published_at))) {
    throw refused(`This ${of.what} was published or has figures, so it can only be archived.`);
  }
  const gone = await of.model.deleteOne({ _id: record._id, state: 'DRAFT', published_at: null });
  if (gone.deletedCount === 0) throw refused(`This ${of.what} was just changed. Read it again.`);
  await WxVersionModel.deleteMany({ entity_id: id });
  await note(of, record, 'DELETED', actor, record.content, {});
  return true;
}

export const versionsOf = (id: string): Promise<WxVersionDoc[]> => WxVersionModel.find({ entity_id: id }, { content: 0 }).sort({ version: -1 }).lean<WxVersionDoc[]>().exec();

export async function versionOf(id: string, version: number): Promise<WxVersionDoc> {
  const found = await WxVersionModel.findOne({ entity_id: id, version }).lean<WxVersionDoc>();
  if (!found) throw notFound(`version ${version}`);
  return found;
}
