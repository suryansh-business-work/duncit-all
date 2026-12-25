import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { TutorialModel, type ITutorial, type TutorialStatus } from './tutorial.model';
import { TUTORIAL_RW } from './tutorial.access';
import { STAFF_LEARNING_PORTALS } from './tutorial.audience';
import { notFound, toObjectId, toTutorialPub } from './tutorial.mappers';
import { TUTORIAL_TABLE_CONFIG } from './tutorial.service';
import { knownPortal } from './learningPeople';
import { LearningProgressModel } from './learningProgress.model';
import { MANAGE_MAX_IDS, VIDEO_KEY_EXPR } from './learning.constants';

/**
 * The video library of the Learning console, and the two bulk actions on it.
 * The Support and Website seats see and change every recording; the Learning
 * manager sees the recordings filed under a portal and changes only staff-only
 * ones. Both checks are made here, never left to the screen.
 */

const refuse = (message: string, code: string, field?: string) =>
  new GraphQLError(message, { extensions: { code, ...(field ? { field } : {}) } });

/** The columns the library can sort and filter by: the Support table's, plus the numbers a manager reads. */
export const LIBRARY_TABLE: TableEntityConfig = {
  searchFields: [...TUTORIAL_TABLE_CONFIG.searchFields, 'playlist', 'pair_key'],
  sortFields: { ...TUTORIAL_TABLE_CONFIG.sortFields, play_count: 'play_count', size_bytes: 'size_bytes', pair_key: 'pair_key' },
  filterFields: { ...TUTORIAL_TABLE_CONFIG.filterFields, audience: { type: 'enum' }, pair_key: { type: 'string' }, size_bytes: { type: 'number' } },
  defaultSort: { portal: 1, playlist: 1, sort_order: 1, created_at: -1 },
};

/** Who changes a recording: every recording for Support and Website, a staff-only one for the Learning manager. */
const mayChange = (actor: AuthUser, doc: { audience?: string | null }) => hasRole(actor, TUTORIAL_RW) || doc.audience === 'STAFF';

/** The recordings the actor can see at all: every one, or those filed under a staff portal. */
const visibleTo = (actor: AuthUser) => (hasRole(actor, TUTORIAL_RW) ? {} : { portal: { $in: [...STAFF_LEARNING_PORTALS] } });

export interface LibraryArgs {
  query?: TableQueryInput | null;
  portal?: string | null;
  status?: TutorialStatus | null;
}

/** How many people completed each recording (ticked by hand or watched), by recording id. */
async function completionsOf(ids: readonly Types.ObjectId[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await LearningProgressModel.aggregate<{ _id: Types.ObjectId; people: number }>([
    { $match: { tutorial_id: { $in: [...ids] }, completed: true } },
    { $group: { _id: '$tutorial_id', people: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.people]));
}

/** What the library holds over every recording the base filter reaches, not just the page. */
async function storageTotals(base: Record<string, unknown>) {
  const [totals] = await TutorialModel.aggregate<{
    recordings: number;
    keys: string[];
    published: number;
    drafts: number;
    total_seconds: number;
    total_bytes: number;
  }>([
    { $match: base },
    {
      $group: {
        _id: null,
        recordings: { $sum: 1 },
        keys: { $addToSet: VIDEO_KEY_EXPR },
        published: { $sum: { $cond: [{ $eq: ['$status', 'PUBLISHED'] }, 1, 0] } },
        drafts: { $sum: { $cond: [{ $eq: ['$status', 'DRAFT'] }, 1, 0] } },
        total_seconds: { $sum: '$duration_sec' },
        total_bytes: { $sum: '$size_bytes' },
      },
    },
  ]);
  return {
    recordings: totals?.recordings ?? 0,
    videos: totals?.keys.length ?? 0,
    published: totals?.published ?? 0,
    drafts: totals?.drafts ?? 0,
    total_seconds: totals?.total_seconds ?? 0,
    total_bytes: totals?.total_bytes ?? 0,
  };
}

/** One recording as the library shows it. */
function libraryRow(actor: AuthUser, doc: ITutorial, completions: ReadonlyMap<string, number>) {
  const pub = toTutorialPub(doc);
  return {
    id: pub.id,
    title: pub.title,
    description: pub.description,
    thumbnail_url: pub.thumbnail_url,
    video_url: pub.video_url,
    chapters: pub.chapters,
    audience: pub.audience,
    portal: pub.portal,
    playlist: pub.playlist,
    language: pub.language,
    pair_key: pub.pair_key,
    status: pub.status,
    sort_order: pub.sort_order,
    duration_sec: pub.duration_sec,
    size_bytes: pub.size_bytes,
    play_count: pub.play_count,
    view_count: pub.view_count,
    completions: completions.get(pub.id) ?? 0,
    like_count: pub.like_count,
    comment_count: pub.comment_count,
    created_at: pub.created_at,
    updated_at: pub.updated_at,
    editable: mayChange(actor, doc),
    tutorial: pub,
  };
}

/** One recording of the library; null when there is none the actor can see. */
export async function learningVideo(actor: AuthUser, tutorialId: string) {
  const _id = toObjectId(tutorialId, 'tutorial_id');
  const doc = await TutorialModel.findOne({ _id, ...visibleTo(actor) });
  return doc ? libraryRow(actor, doc, await completionsOf([doc._id])) : null;
}

/** One page of the library with each recording's numbers and whether the actor may change it. */
export async function learningVideosTable(actor: AuthUser, args: LibraryArgs) {
  const portal = knownPortal(args.portal);
  const base = { ...visibleTo(actor), ...(portal ? { portal } : {}), ...(args.status ? { status: args.status } : {}) };
  const { docs, total, page, page_size } = await runTableQuery<ITutorial>(TutorialModel, base, args.query, LIBRARY_TABLE);
  const [completions, totals] = await Promise.all([completionsOf(docs.map((doc) => doc._id)), storageTotals(base)]);
  const rows = docs.map((doc) => libraryRow(actor, doc, completions));
  return { rows, total, page, page_size, totals };
}

/** The ids as ObjectIds: 1 to 500, each once. */
function idsOf(ids: readonly string[], field: string): Types.ObjectId[] {
  const unique = [...new Set(ids)];
  if (unique.length === 0) throw refuse('Pick at least one video', 'BAD_USER_INPUT', field);
  if (unique.length > MANAGE_MAX_IDS) throw refuse(`Pick at most ${MANAGE_MAX_IDS} videos at a time`, 'BAD_USER_INPUT', field);
  return unique.map((id) => toObjectId(id, field));
}

/**
 * Publishes or unpublishes recordings in one go. All or nothing: an unknown id
 * is NOT_FOUND and one the actor may not change is FORBIDDEN, before anything is written.
 * Returns how many actually changed.
 */
export async function setLearningVideosStatus(actor: AuthUser, ids: readonly string[], status: TutorialStatus): Promise<number> {
  const _ids = idsOf(ids, 'ids');
  const docs = await TutorialModel.find({ _id: { $in: _ids } }).select('audience').lean();
  if (docs.length !== _ids.length) throw notFound('Tutorial');
  if (!docs.every((doc) => mayChange(actor, doc))) throw refuse('The Learning console changes staff-only videos only', 'FORBIDDEN');
  const result = await TutorialModel.updateMany({ _id: { $in: _ids }, status: { $ne: status } }, { $set: { status } });
  return result.modifiedCount;
}

/**
 * Puts a playlist in the order given: the first id gets 0, the next 1 and so
 * on, and recordings of the playlist left out follow in their old order. Every
 * id must belong to the playlist, and the actor must be able to change all of it.
 */
export async function reorderLearningPlaylist(actor: AuthUser, portalKey: string, playlistName: string, ids: readonly string[]): Promise<boolean> {
  const portal = knownPortal(portalKey);
  const playlist = playlistName.trim();
  if (!portal) throw refuse('Pick the portal', 'BAD_USER_INPUT', 'portal');
  if (!playlist) throw refuse('Pick the playlist', 'BAD_USER_INPUT', 'playlist');
  const listed = idsOf(ids, 'ids');
  const rows = await TutorialModel.find({ portal, playlist }).select('audience sort_order created_at').sort({ sort_order: 1, created_at: -1, _id: 1 }).lean();
  const known = new Set(rows.map((row) => String(row._id)));
  if (!listed.every((id) => known.has(String(id)))) throw refuse('A video is not in this playlist', 'BAD_USER_INPUT', 'ids');
  if (!rows.every((row) => mayChange(actor, row))) throw refuse('The Learning console changes staff-only videos only', 'FORBIDDEN');
  const first = new Set(listed.map(String));
  const order = [...listed, ...rows.map((row) => row._id).filter((id) => !first.has(String(id)))];
  const current = new Map(rows.map((row) => [String(row._id), row.sort_order ?? 0]));
  const changes = order.flatMap((id, index) => (current.get(String(id)) === index ? [] : [{ updateOne: { filter: { _id: id }, update: { $set: { sort_order: index } } } }]));
  if (changes.length > 0) await TutorialModel.bulkWrite(changes);
  return true;
}
