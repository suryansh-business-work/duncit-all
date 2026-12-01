import type { GraphQLContext } from '@context';
import { hasRole, requireRole } from '@middleware/rbac';
import { PUBLISH_ROLES } from './social.publish.roles';
import { socialCalendarBulk, type BulkActor, type RescheduleInput } from './social.calendar.bulk';
import { QUALITY_PARAMETER_LIBRARY, loadCalendarSettings, saveCalendarSettings } from './social.calendar.settings';
import { nextFreeTimes, suggestedTimes, weeklyGoals } from './social.calendar.times';
import { socialQualityService } from './social.quality';
import type { QualityMedia } from './social.quality.content';
import type { CalendarRef } from './social.quality.model';
import { qualityReport } from './social.quality.report';
import type { SocialPlatform } from './social.types';

/** Who works on the calendar: an editor too. What an editor may not do is refused inside, or asked for by PUBLISH_ROLES here. */
const EDITOR_ROLES = [...PUBLISH_ROLES, 'MARKETING_EDITOR'];

type Ctx = GraphQLContext;

interface QualityDraftInput {
  platforms: SocialPlatform[];
  text: string;
  captions?: { platform: SocialPlatform; text: string }[] | null;
  media?: QualityMedia[] | null;
  post_type?: string | null;
  first_comment?: string | null;
}

/** The person, and whether what is cleared to go out is theirs to change. */
const actorOf = (ctx: Ctx): BulkActor => {
  const user = requireRole(ctx, EDITOR_ROLES);
  return { id: user.id, publisher: hasRole(user, PUBLISH_ROLES) };
};

/** The settings as the form needs them: with the parameters Duncit offers ready-made. */
const withLibrary = <T extends object>(settings: T) => ({ ...settings, quality_parameter_library: [...QUALITY_PARAMETER_LIBRARY] });

export const socialCalendarResolvers = {
  Query: {
    socialCalendarSettings: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return withLibrary(await loadCalendarSettings());
    },
    socialPostQuality: (_p: unknown, args: CalendarRef, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return socialQualityService.get({ kind: args.kind, id: args.id });
    },
    socialQualityReport: (_p: unknown, args: { from: string; to: string; platform?: SocialPlatform | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return qualityReport(args.from, args.to, args.platform);
    },
    socialNextFreeTimes: (_p: unknown, args: { platforms?: SocialPlatform[] | null; count?: number | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return nextFreeTimes(args.platforms ?? [], args.count ?? 1);
    },
    socialSuggestedTimes: (_p: unknown, args: { platform?: SocialPlatform | null }, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return suggestedTimes(args.platform);
    },
    socialWeeklyGoals: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, EDITOR_ROLES);
      return weeklyGoals();
    },
  },
  Mutation: {
    saveSocialCalendarSettings: async (_p: unknown, args: { input: Record<string, unknown> }, ctx: Ctx) => {
      const user = requireRole(ctx, PUBLISH_ROLES);
      return withLibrary(await saveCalendarSettings(args.input, user.id));
    },
    checkSocialPostsQuality: (_p: unknown, args: { posts: CalendarRef[] }, ctx: Ctx) => {
      const user = requireRole(ctx, EDITOR_ROLES);
      return socialQualityService.check(args.posts, user.id);
    },
    checkSocialDraftQuality: (_p: unknown, { input }: { input: QualityDraftInput }, ctx: Ctx) => {
      const user = requireRole(ctx, EDITOR_ROLES);
      const draft = {
        platforms: input.platforms,
        text: input.text.trim(),
        captions: input.captions ?? [],
        media: input.media ?? [],
        post_type: input.post_type ?? 'FEED',
        first_comment: input.first_comment ?? '',
      };
      return socialQualityService.checkDraft(draft, user.id);
    },
    deleteSocialCalendarPosts: (_p: unknown, args: { posts: CalendarRef[]; from_networks?: boolean | null }, ctx: Ctx) =>
      socialCalendarBulk.remove(args.posts, Boolean(args.from_networks), actorOf(ctx)),
    rescheduleSocialPosts: (_p: unknown, args: { ids: string[] } & RescheduleInput, ctx: Ctx) =>
      socialCalendarBulk.reschedule(args.ids, { scheduled_at: args.scheduled_at, shift_minutes: args.shift_minutes }, actorOf(ctx)),
    moveSocialPostsToDrafts: (_p: unknown, args: { ids: string[] }, ctx: Ctx) => socialCalendarBulk.toDrafts(args.ids, actorOf(ctx)),
    labelSocialPosts: (_p: unknown, args: { ids: string[]; add?: string[] | null; remove?: string[] | null }, ctx: Ctx) =>
      socialCalendarBulk.label(args.ids, args.add ?? [], args.remove ?? [], actorOf(ctx)),
  },
};
