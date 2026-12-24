import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { TutorialModel, type TutorialLanguage } from './tutorial.model';
import { clampPaging, toObjectId, toTutorialPub } from './tutorial.mappers';
import { canWatchStaffPortal, staffPortalsFor } from './tutorial.audience';
import { viewerFlags } from './tutorialEngagement.service';
import { uniqueRows, withPairWatched } from './learningUnique';
import { groupVideos, loadCatalog } from './learningCatalog';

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

export const tutorialStaffService = {
  /** Published staff videos, by portal, then playlist, then curated order, with the viewer's own flags. */
  async list(viewerId: string, roles: readonly string[], args: StaffLearningsArgs) {
    const portals = portalsAsked(roles, args.portal);
    const { page, pageSize, skip } = clampPaging(args.page, args.page_size, STAFF_PAGE_SIZE, STAFF_MAX_PAGE_SIZE);
    const filter: Record<string, unknown> = { status: 'PUBLISHED', portal: { $in: portals } };
    const search = args.search?.trim();
    if (search) {
      const regex = escapedSearchRegex(search);
      filter.$or = [{ title: regex }, { description: regex }, { playlist: regex }];
    }
    const [docs, total] = args.unique
      ? await uniqueRows({ filter, sort: STAFF_ORDER, skip, limit: pageSize, language: args.language })
      : await Promise.all([
          TutorialModel.find(filter).sort(STAFF_ORDER).skip(skip).limit(pageSize),
          TutorialModel.countDocuments(filter),
        ]);
    const viewer = toObjectId(viewerId, 'user');
    const own = await viewerFlags(viewer, docs.map((doc) => doc._id as Types.ObjectId));
    const flags = args.unique ? await withPairWatched(own, viewer, docs) : own;
    return {
      rows: docs.map((doc) => toTutorialPub(doc, flags)),
      total,
      page,
      page_size: pageSize,
      has_more: skip + docs.length < total,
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
