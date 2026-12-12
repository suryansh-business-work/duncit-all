/**
 * Who opened a pod — the people behind its `pod_hits`.
 *
 * `pod_hits` is a bare counter, so a console could say "12 views" but never by
 * whom. Each counted view now also lands here: one row per (pod, viewer), with
 * how many times they opened it and when, and ONE row per pod (`user_id: null`)
 * for every view made without signing in. One row per viewer, not per view, so
 * the collection grows with people, not with page loads.
 *
 * Views counted before this existed have no viewer; the list reports them as
 * "not tracked" rather than inventing anyone.
 */
import { GraphQLError } from 'graphql';
import { Schema, Types, model } from 'mongoose';
import { PodModel } from './pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';

export interface IPodView {
  pod_id: Types.ObjectId;
  /** null = everyone who viewed without signing in. */
  user_id: Types.ObjectId | null;
  views: number;
  first_viewed_at: Date;
  last_viewed_at: Date;
}

const podViewSchema = new Schema<IPodView>(
  {
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    views: { type: Number, default: 0, min: 0 },
    first_viewed_at: { type: Date, required: true },
    last_viewed_at: { type: Date, required: true },
  },
  { collection: 'pod_views', versionKey: false }
);
// One row per viewer per pod (the upsert's key), and the list's newest-first read.
podViewSchema.index({ pod_id: 1, user_id: 1 }, { unique: true });
podViewSchema.index({ pod_id: 1, last_viewed_at: -1 });

export const PodViewModel = model<IPodView>('PodView', podViewSchema);

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 25;

/**
 * Count one view against its viewer. Two first views at once race on the
 * unique index; the loser's duplicate-key error is retried once, when the row
 * exists and the increment simply applies.
 */
export async function recordPodView(podId: string, viewerId: string | null, now = new Date()): Promise<void> {
  const userId = viewerId && Types.ObjectId.isValid(viewerId) ? new Types.ObjectId(viewerId) : null;
  const upsert = () =>
    PodViewModel.updateOne(
      { pod_id: new Types.ObjectId(podId), user_id: userId },
      { $inc: { views: 1 }, $set: { last_viewed_at: now }, $setOnInsert: { first_viewed_at: now } },
      { upsert: true }
    );
  try {
    await upsert();
  } catch (error: unknown) {
    if ((error as { code?: unknown } | null)?.code !== 11000) throw error;
    await upsert();
  }
}

export interface PodViewerRow {
  user_id: string | null;
  name: string | null;
  username: string | null;
  photo: string | null;
  anonymous: boolean;
  views: number;
  first_viewed_at: string;
  last_viewed_at: string;
}

export interface PodViewersPage {
  total_views: number;
  signed_in_views: number;
  anonymous_views: number;
  untracked_views: number;
  viewers: number;
  rows: PodViewerRow[];
  total_rows: number;
  page: number;
  page_size: number;
}

const clampPage = (value: number | null | undefined, fallback: number, max: number) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : fallback;
};

/** The profile fields a viewer row is named and pictured from. */
interface ViewerUser {
  _id: Types.ObjectId;
  profile?: { first_name?: string | null; last_name?: string | null; username?: string | null; profile_photo?: string | null } | null;
}

const fullName = (user: ViewerUser | null | undefined): string | null =>
  `${user?.profile?.first_name ?? ''} ${user?.profile?.last_name ?? ''}`.trim() || null;

/**
 * One page of a pod's viewers, newest first, with the totals the dialog heads
 * with. Callers check who may read it; this only reads.
 */
export async function listPodViewers(
  podDocId: string,
  page?: number | null,
  pageSize?: number | null
): Promise<PodViewersPage> {
  if (!Types.ObjectId.isValid(podDocId)) {
    throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
  }
  const pod = await PodModel.findById(podDocId).select('pod_hits').setOptions({ includeDeleted: true }).lean();
  if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });

  const size = clampPage(pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const current = clampPage(page, 1, Number.MAX_SAFE_INTEGER);
  const podId = new Types.ObjectId(podDocId);
  const [totals, rows] = await Promise.all([
    PodViewModel.aggregate<{ _id: boolean; views: number; rows: number }>([
      { $match: { pod_id: podId } },
      { $group: { _id: { $eq: ['$user_id', null] }, views: { $sum: '$views' }, rows: { $sum: 1 } } },
    ]),
    PodViewModel.find({ pod_id: podId })
      .sort({ last_viewed_at: -1, _id: -1 })
      .skip((current - 1) * size)
      .limit(size)
      .lean(),
  ]);
  const anonymous = totals.find((row) => row._id === true);
  const signedIn = totals.find((row) => row._id === false);
  const userIds = rows.map((row) => row.user_id).filter((id): id is Types.ObjectId => !!id);
  const users = userIds.length
    ? await UserModel.find({ _id: { $in: userIds } })
        .select('profile.first_name profile.last_name profile.username profile.profile_photo')
        .lean<ViewerUser[]>()
    : [];
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const total_views = Math.max(0, Number(pod.pod_hits ?? 0));
  const tracked = (anonymous?.views ?? 0) + (signedIn?.views ?? 0);

  return {
    total_views,
    signed_in_views: signedIn?.views ?? 0,
    anonymous_views: anonymous?.views ?? 0,
    untracked_views: Math.max(0, total_views - tracked),
    viewers: signedIn?.rows ?? 0,
    total_rows: (signedIn?.rows ?? 0) + (anonymous?.rows ?? 0),
    page: current,
    page_size: size,
    rows: rows.map((row) => {
      const user = row.user_id ? byId.get(String(row.user_id)) : null;
      return {
        user_id: row.user_id ? String(row.user_id) : null,
        name: fullName(user),
        username: user?.profile?.username ?? null,
        photo: user?.profile?.profile_photo ?? null,
        anonymous: !row.user_id,
        views: row.views,
        first_viewed_at: new Date(row.first_viewed_at).toISOString(),
        last_viewed_at: new Date(row.last_viewed_at).toISOString(),
      };
    }),
  };
}

/** Record a view without letting a failed write cost the page its hit count. */
export function recordPodViewSafely(podId: string, viewerId: string | null): Promise<void> {
  return recordPodView(podId, viewerId).catch((error) => {
    logs.server.error('pod', 'recordPodView', { error, podId, msg: 'pod viewer row not written' });
  });
}
