import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { TutorialModel, type TutorialLanguage } from './tutorial.model';
import { clampPaging, toObjectId, toTutorialPub } from './tutorial.mappers';
import { canWatchStaffPortal, staffPortalsFor } from './tutorial.audience';
import { viewerFlags } from './tutorialEngagement.service';
import { uniqueRows, withPairWatched } from './learningUnique';
import { groupVideos, loadCatalog, playlistRenames, videosInPlaylist, type CatalogRow, type CatalogVideo } from './learningCatalog';
import { DEFAULT_PAIR_LANGUAGE, listSlug, namesPlaylist } from './learning.constants';
import { progressByUser, progressRows, type ProgressRow } from './learningStats';
import { videoStatus } from './learningFigures';

/**
 * The Learning console (learning.duncit.com): the videos filed under the portals
 * the signed-in person works in — staff-only ones, and member ones that are
 * filed under a portal too (the Partners training). Nobody else reads the
 * staff-only ones: the member feed, duncit.com/apps, share links and captions
 * all leave them out.
 */

const STAFF_PAGE_SIZE = 20;
const STAFF_MAX_PAGE_SIZE = 100;

export interface StaffLearningsArgs {
  portal?: string | null;
  search?: string | null;
  page?: number | null;
  page_size?: number | null;
  /** One row per video (its English and Hindi recordings are one): the recording in `language`, else the other. */
  unique?: boolean | null;
  /** The language `unique` prefers; English when left out. */
  language?: TutorialLanguage | null;
  /** Only the videos of the playlist with this slug; "unfiled" for those with none. */
  playlist_slug?: string | null;
}

const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });

/** The portals these roles may watch; refused when there are none — a member or partner is not staff. */
export function requireStaffPortals(roles: readonly string[]): string[] {
  const portals = staffPortalsFor(roles);
  if (portals.length === 0) throw forbidden('Learning is for Duncit staff');
  return portals;
}

/** The one portal asked for, or every portal the person may watch. */
function portalsAsked(roles: readonly string[], portal: string | null | undefined): string[] {
  const visible = requireStaffPortals(roles);
  const asked = portal?.trim().toLowerCase();
  if (!asked) return visible;
  if (!canWatchStaffPortal(asked, roles)) throw forbidden('You do not work in this portal');
  return [asked];
}

/** The console's own name (the Learning console localises it by key when it can). */
export const LABELS = new Map(PORTAL_REGISTRY.map((entry) => [entry.key, entry.name]));

const STAFF_ORDER = { portal: 1, playlist: 1, sort_order: 1, created_at: -1, _id: 1 } as const;

interface ListFilter {
  status: 'PUBLISHED';
  portal: { $in: string[] };
  $or?: Record<string, RegExp>[];
  _id?: { $in: Types.ObjectId[] };
}

/** The recordings of the videos that match the playlist asked and, when searched, the words typed. */
async function videoRecordingIds(videos: CatalogVideo[], filter: ListFilter, slug: string): Promise<string[]> {
  let matched = slug ? videosInPlaylist(videos, slug) : videos;
  if (filter.$or) {
    const found = await TutorialModel.find(filter).select('_id').lean();
    const hits = new Set(found.map((doc) => String(doc._id)));
    matched = matched.filter((video) => video.rows.some((row) => hits.has(row.id)));
  }
  return matched.flatMap((video) => video.rows.map((row) => row.id));
}

const rowIdsInPlaylist = (rows: CatalogRow[], slug: string): string[] => rows.filter((row) => namesPlaylist(row.playlist, slug)).map((row) => row.id);

/**
 * Which recordings the list is drawn from, and the playlist names to unify. One
 * row per video is chosen from WHOLE videos: a search that matches only the
 * Hindi recording still answers with the preferred one, under one playlist.
 */
async function listSource(portals: string[], args: StaffLearningsArgs) {
  const filter: ListFilter = { status: 'PUBLISHED', portal: { $in: portals } };
  const search = args.search?.trim();
  const slug = args.playlist_slug?.trim() ?? '';
  if (search) {
    const regex = escapedSearchRegex(search);
    filter.$or = [{ title: regex }, { description: regex }, { playlist: regex }];
  }
  if (!args.unique && !slug) return { filter, rename: [] };

  const language = args.language || DEFAULT_PAIR_LANGUAGE;
  const catalog = await loadCatalog(portals);
  const rename = args.unique ? playlistRenames(catalog, language) : [];
  if (args.unique && !search && !slug) return { filter, rename };

  const ids = args.unique ? await videoRecordingIds(groupVideos(catalog, language), filter, slug) : rowIdsInPlaylist(catalog, slug);
  // One row per video already applied the words to whole videos; a flat list still applies them to each row.
  if (args.unique) delete filter.$or;
  filter._id = { $in: ids.map((id) => new Types.ObjectId(id)) };
  return { filter, rename };
}

/** One page of recordings, how many there are, and which videos have a single language (one row per video only). */
async function pageOf(portals: string[], args: StaffLearningsArgs, skip: number, limit: number) {
  const { filter, rename } = await listSource(portals, args);
  if (args.unique) return uniqueRows({ filter: { ...filter }, sort: STAFF_ORDER, skip, limit, language: args.language, rename });
  const [docs, total] = await Promise.all([
    TutorialModel.find(filter).sort(STAFF_ORDER).skip(skip).limit(limit),
    TutorialModel.countDocuments(filter),
  ]);
  return [docs, total, new Map<string, string | null>()] as const;
}

/** A playlist's card: its videos in play order, counted for the person asking. */
function playlistCard(playlist: string, videos: CatalogVideo[], progress: ReadonlyMap<string, ProgressRow>) {
  const inOrder = [...videos].sort((a, b) => a.lead.sort_order - b.lead.sort_order);
  const figures = new Map([...progress].map(([id, row]) => [id, { completed: row.completed === true, watched_sec: row.watched_sec ?? 0 }]));
  const states = inOrder.map((video) => videoStatus(video, figures));
  return {
    playlist: playlist || null,
    slug: listSlug(playlist),
    videos_total: inOrder.length,
    videos_completed: states.filter((state) => state.completed).length,
    videos_started: states.filter((state) => state.started && !state.completed).length,
    total_seconds: inOrder.reduce((sum, video) => sum + video.lead.duration_sec, 0),
    lead_id: inOrder[0].lead.id,
  };
}

export const tutorialStaffService = {
  /** Published staff videos, by portal, then playlist, then curated order, with the viewer's own flags. */
  async list(viewerId: string, roles: readonly string[], args: StaffLearningsArgs) {
    const portals = portalsAsked(roles, args.portal);
    const { page, pageSize, skip } = clampPaging(args.page, args.page_size, STAFF_PAGE_SIZE, STAFF_MAX_PAGE_SIZE);
    const [docs, total, only] = await pageOf(portals, args, skip, pageSize);
    const viewer = toObjectId(viewerId, 'user');
    const own = await viewerFlags(viewer, docs.map((doc) => doc._id as Types.ObjectId));
    const flags = args.unique ? await withPairWatched(own, viewer, docs) : own;
    return {
      rows: docs.map((doc) => ({ ...toTutorialPub(doc, flags), only_language: only.get(String(doc._id)) ?? null })),
      total,
      page,
      page_size: pageSize,
      has_more: skip + docs.length < total,
    };
  },

  /** One portal's playlists in play order, with the person's own progress; read from the catalog alone. */
  async playlists(viewerId: string, roles: readonly string[], portal: string, language?: TutorialLanguage | null) {
    requireStaffPortals(roles);
    const key = portal.trim().toLowerCase();
    if (!canWatchStaffPortal(key, roles)) throw forbidden('You do not work in this portal');
    const catalog = await loadCatalog([key]);
    const viewer = toObjectId(viewerId, 'user');
    const rows = await progressRows([viewer], catalog.map((row) => row.id));
    const progress = progressByUser(rows).get(String(viewer)) ?? new Map<string, ProgressRow>();
    const byName = new Map<string, CatalogVideo[]>();
    for (const video of groupVideos(catalog, language || DEFAULT_PAIR_LANGUAGE)) {
      byName.set(video.playlist, [...(byName.get(video.playlist) ?? []), video]);
    }
    return [...byName]
      .sort(([a], [b]) => Number(a > b) - Number(a < b))
      .map(([playlist, videos]) => playlistCard(playlist, videos, progress));
  },

  /** Where a video opens in the console; null when there is none this person may watch. */
  async link(roles: readonly string[], tutorialId: string, language?: TutorialLanguage | null) {
    const catalog = await loadCatalog(requireStaffPortals(roles));
    const preferred = language || DEFAULT_PAIR_LANGUAGE;
    const video = groupVideos(catalog, preferred).find((entry) => entry.rows.some((row) => row.id === tutorialId));
    if (!video) return null;
    return {
      portal: video.portal,
      playlist: video.playlist || null,
      slug: listSlug(video.playlist),
      // The preferred recording when there is one, else the one that was asked for.
      tutorial_id: video.lead.language === preferred ? video.lead.id : tutorialId,
    };
  },

  /**
   * Every portal the person may watch, with its published videos counted in one
   * read: `count` is VIDEOS (a video's two languages are one), `row_count` the
   * recordings, and the seconds and bytes those videos hold.
   */
  async portals(roles: readonly string[]) {
    const visible = requireStaffPortals(roles);
    const videos = groupVideos(await loadCatalog(visible));
    const rows = new Map(visible.map((portal) => [portal, videos.filter((video) => video.portal === portal)]));
    return visible.map((portal) => {
      const own = rows.get(portal) ?? [];
      return {
        portal,
        label: LABELS.get(portal),
        count: own.length,
        row_count: own.reduce((sum, video) => sum + video.rows.length, 0),
        total_seconds: own.reduce((sum, video) => sum + video.lead.duration_sec, 0),
        total_bytes: own.reduce((sum, video) => sum + video.lead.size_bytes, 0),
      };
    });
  },
};
