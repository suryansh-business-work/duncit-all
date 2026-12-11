import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { logs } from '@observability/log';
import { memberNames } from './social.chat.clicks';
import { EDITOR_ROLES, PUBLISH_ROLES } from './social.publish.roles';
import { socialPublishService, type ScheduledPostInput } from './social.publish.service';
import { loadPublishGuard, savePublishGuardLimits, setPublishingStopped, type PublishGuardSettings } from './social.publishGuard.model';

/**
 * Social Accounts › Guard over GraphQL (and so over MCP). Everyone who
 * writes posts reads the guard and dry-runs a post; only a manager changes
 * the limits or pulls the emergency stop.
 */
type Ctx = GraphQLContext;

const iso = (value: Date | null) => (value ? value.toISOString() : null);

async function published(guard: PublishGuardSettings) {
  const names = await memberNames([guard.stopped_by, guard.updated_by].filter(Boolean));
  return {
    stopped: guard.stopped,
    stop_reason: guard.stop_reason,
    stopped_by_name: names.get(guard.stopped_by) ?? '',
    stopped_at: iso(guard.stopped_at),
    daily_limit: guard.daily_limit,
    min_interval_minutes: guard.min_interval_minutes,
    duplicate_window_days: guard.duplicate_window_days,
    caption_similarity: guard.caption_similarity,
    updated_by_name: names.get(guard.updated_by) ?? '',
    updated_at: iso(guard.updated_at),
  };
}

export const publishGuardQueries = {
  socialPublishGuard: async (_p: unknown, _args: unknown, ctx: Ctx) => {
    requireRole(ctx, EDITOR_ROLES);
    return published(await loadPublishGuard());
  },
  socialPublishCheck: async (_p: unknown, args: { input: ScheduledPostInput; id?: string | null }, ctx: Ctx) => {
    const user = requireRole(ctx, EDITOR_ROLES);
    return socialPublishService.preview(args.input, user.id, args.id);
  },
};

export const publishGuardMutations = {
  saveSocialPublishGuard: async (_p: unknown, args: { input: Record<string, unknown> }, ctx: Ctx) => {
    const user = requireRole(ctx, PUBLISH_ROLES);
    return published(await savePublishGuardLimits(args.input, user.id));
  },
  setSocialPublishingStopped: async (_p: unknown, args: { stopped: boolean; reason?: string | null }, ctx: Ctx) => {
    const user = requireRole(ctx, PUBLISH_ROLES);
    const guard = await setPublishingStopped(args.stopped, args.reason, user.id);
    logs.server.warn('social-publish-guard', 'setSocialPublishingStopped', { user_id: user.id, stopped: guard.stopped, msg: guard.stopped ? 'publishing stopped' : 'publishing started again' });
    return published(guard);
  },
};
