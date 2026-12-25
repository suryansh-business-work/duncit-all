import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser, GraphQLContext } from '@context';
import { hasRole, requireRole } from '@middleware/rbac';
import { TutorialModel, type TutorialAudience } from './tutorial.model';
import { notFound, toObjectId } from './tutorial.mappers';
import { canWatch } from './tutorial.audience';

/**
 * Tutorials are authored in the Support portal by the same seats that write its
 * FAQs (see faq.resolver FAQ_RW) — the server is the gate, not the nav. Support
 * alone runs Learnings itself: topics, settings, insights and the dashboard.
 */
export const TUTORIAL_ADMIN: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'SUPPORT_MANAGER'];

/** Writing the videos: Support, and the Website portal, which lists them under duncit.com/apps. */
export const TUTORIAL_RW: readonly string[] = [...TUTORIAL_ADMIN, 'WEBSITE_MANAGER'];

/** The Learning console's own seat writes staff-only videos too, and only those. */
export const TUTORIAL_STAFF_RW: readonly string[] = [...TUTORIAL_RW, 'LEARNING_MANAGER'];

/** Who reads the Learnings settings (the formats and size an upload must meet): Support, and the Learning console's seat that uploads. */
export const TUTORIAL_SETTINGS_READERS: readonly string[] = [...TUTORIAL_ADMIN, 'LEARNING_MANAGER'];

/** Who may watch a stored video; null when the id names none (the service gives that answer). */
async function storedAudience(id: string): Promise<TutorialAudience | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  const doc = await TutorialModel.findById(id).select('audience').lean();
  return doc ? (doc.audience ?? 'PUBLIC') : null;
}

/**
 * TUTORIAL_RW writes any video. LEARNING_MANAGER writes only staff-only ones:
 * a new video must be sent as STAFF, and an edit, publish or delete must find
 * a STAFF video and leave it STAFF — it can never put a video in front of members.
 */
export async function requireTutorialWriter(
  ctx: GraphQLContext,
  target: { tutorial_id?: string; audience?: TutorialAudience | null }
): Promise<AuthUser> {
  const actor = requireRole(ctx, TUTORIAL_STAFF_RW);
  if (hasRole(actor, TUTORIAL_RW)) return actor;
  const sent = target.audience ?? (target.tutorial_id ? 'STAFF' : 'PUBLIC');
  const stored = target.tutorial_id ? await storedAudience(target.tutorial_id) : null;
  if (sent !== 'STAFF' || (stored ?? 'STAFF') !== 'STAFF') {
    throw new GraphQLError('The Learning console writes staff-only videos only', { extensions: { code: 'FORBIDDEN' } });
  }
  return actor;
}

/** Whether these roles may write this stored video (the rule requireTutorialWriter applies). */
export function mayWriteTutorial(roles: readonly string[], doc: { audience?: TutorialAudience | null }): boolean {
  const holds = (allowed: readonly string[]) => roles.some((role) => allowed.includes(role));
  return holds(TUTORIAL_RW) || (doc.audience === 'STAFF' && holds(TUTORIAL_STAFF_RW));
}

/** The denormalised counters on a tutorial. */
export type TutorialCounter =
  | 'like_count'
  | 'comment_count'
  | 'view_count'
  | 'play_count'
  | 'share_count'
  | 'download_count'
  | 'save_count'
  | 'helpful_count'
  | 'not_helpful_count';

/**
 * Only a PUBLISHED tutorial can be liked, saved, rated, shared, commented on or
 * watched, and a staff-only one only by the staff of its portal: to anyone else
 * it does not exist (NOT_FOUND, never FORBIDDEN, so its id gives nothing away).
 */
export async function requirePublished(id: string, roles: readonly string[] = []): Promise<Types.ObjectId> {
  const _id = toObjectId(id, 'tutorial_id');
  const doc = await TutorialModel.findOne({ _id, status: 'PUBLISHED' }).select('audience portal').lean();
  if (!doc || !canWatch(doc, roles)) throw notFound('Tutorial');
  return _id;
}

/** The counter as it stands now, never below zero. */
export async function countOf(_id: Types.ObjectId, field: TutorialCounter): Promise<number> {
  const doc = await TutorialModel.findById(_id).select(field).lean<Record<string, number>>();
  return Math.max(0, doc?.[field] ?? 0);
}

/** One up. */
export const countUp = (_id: Types.ObjectId, field: TutorialCounter) =>
  TutorialModel.updateOne({ _id }, { $inc: { [field]: 1 } });

/** One down, and never past zero. */
export const countDown = (_id: Types.ObjectId, field: TutorialCounter) =>
  TutorialModel.updateOne({ _id, [field]: { $gt: 0 } }, { $inc: { [field]: -1 } });
