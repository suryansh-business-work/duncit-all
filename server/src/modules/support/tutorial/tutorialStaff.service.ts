import { GraphQLError } from 'graphql';
import type { Types } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { TutorialModel } from './tutorial.model';
import { clampPaging, toObjectId, toTutorialPub } from './tutorial.mappers';
import { canWatchStaffPortal, staffPortalsFor } from './tutorial.audience';
import { viewerFlags } from './tutorialEngagement.service';

/**
 * The Learning console (learning.duncit.com): the staff-only videos of the
 * portals the signed-in person works in. Nobody else reads them — the member
 * feed, duncit.com/apps, share links and captions all leave them out.
 */

const STAFF_PAGE_SIZE = 20;
const STAFF_MAX_PAGE_SIZE = 100;

export interface StaffLearningsArgs {
  portal?: string | null;
  search?: string | null;
  page?: number | null;
  page_size?: number | null;
}

const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });

/** The portals these roles may watch; refused when there are none — a member or partner is not staff. */
function requireStaffPortals(roles: readonly string[]): string[] {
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
const LABELS = new Map(PORTAL_REGISTRY.map((entry) => [entry.key, entry.name]));

export const tutorialStaffService = {
  /** Published staff videos, by portal, then playlist, then curated order, with the viewer's own flags. */
  async list(viewerId: string, roles: readonly string[], args: StaffLearningsArgs) {
    const portals = portalsAsked(roles, args.portal);
    const { page, pageSize, skip } = clampPaging(args.page, args.page_size, STAFF_PAGE_SIZE, STAFF_MAX_PAGE_SIZE);
    const filter: Record<string, unknown> = { audience: 'STAFF', status: 'PUBLISHED', portal: { $in: portals } };
    const search = args.search?.trim();
    if (search) {
      const regex = escapedSearchRegex(search);
      filter.$or = [{ title: regex }, { description: regex }, { playlist: regex }];
    }
    const [docs, total] = await Promise.all([
      TutorialModel.find(filter).sort({ portal: 1, playlist: 1, sort_order: 1, created_at: -1, _id: 1 }).skip(skip).limit(pageSize),
      TutorialModel.countDocuments(filter),
    ]);
    const flags = await viewerFlags(toObjectId(viewerId, 'user'), docs.map((doc) => doc._id as Types.ObjectId));
    return {
      rows: docs.map((doc) => toTutorialPub(doc, flags)),
      total,
      page,
      page_size: pageSize,
      has_more: skip + docs.length < total,
    };
  },

  /** Every portal the person may watch, with its published staff videos counted in one read. */
  async portals(roles: readonly string[]) {
    const visible = requireStaffPortals(roles);
    const rows = await TutorialModel.aggregate<{ _id: string; count: number }>([
      { $match: { audience: 'STAFF', status: 'PUBLISHED', portal: { $in: visible } } },
      { $group: { _id: '$portal', count: { $sum: 1 } } },
    ]);
    const counts = new Map(rows.map((row) => [row._id, row.count]));
    return visible.map((portal) => ({ portal, label: LABELS.get(portal), count: counts.get(portal) ?? 0 }));
  },
};
