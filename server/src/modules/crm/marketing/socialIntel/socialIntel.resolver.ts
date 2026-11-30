import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { socialFindings } from '@modules/crm/leadQuality/leadQuality.findings';
import { analyzeLookup } from './socialIntel.analysis';
import { isOwnEvent } from './socialIntel.content';
import { socialIntelHealth } from './socialIntel.health';
import { lookupProfile } from './socialIntel.service';
import { loadSocialIntelSettings, saveSocialIntelSettings } from './socialIntel.settings';
import { SOCIAL_INTEL_ENGINE_VERSION, type PostSignals } from './socialIntel.types';

/**
 * Social Intelligence API. Reading a profile is open to the marketing team and
 * CRM staff (both verify leads); account health and the settings are a
 * manager's. Every check is made here on the server — hiding a page is not
 * the permission.
 */

const MANAGERS = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
const READERS = [...new Set([...MANAGERS, 'MARKETING_EDITOR', ...CRM_RW])];
const PAGE = { default: 10, max: 50 };
const PLACE_LIMIT = 80;

type PostFilter = 'ALL' | 'EVENTS' | 'OWN_EVENTS' | 'PROMOTIONS';

const FILTERS: Record<PostFilter, (post: PostSignals) => boolean> = {
  ALL: () => true,
  EVENTS: (post) => post.event,
  OWN_EVENTS: isOwnEvent,
  PROMOTIONS: (post) => post.event && post.role === 'PROMOTION',
};

interface LookupArgs {
  username: string;
  city?: string | null;
  area?: string | null;
  media_limit?: number | null;
  refresh?: boolean | null;
  post_filter?: PostFilter | null;
  post_page?: number | null;
  post_page_size?: number | null;
}

const place = (value: string | null | undefined) => (value ?? '').trim().slice(0, PLACE_LIMIT);

export const socialIntelResolvers = {
  Query: {
    async marketingSocialProfileIntelligence(_p: unknown, args: LookupArgs, ctx: GraphQLContext) {
      requireRole(ctx, READERS);
      const now = new Date();
      const lookup = await lookupProfile(args.username, { media_limit: args.media_limit, refresh: args.refresh === true, now });
      const settings = await loadSocialIntelSettings(now.getTime());
      const lead = { city: place(args.city), area: place(args.area) };
      const analysis = lookup.status === 'OK' || lookup.stale ? analyzeLookup(lookup, lead, settings, now) : null;
      const posts = (analysis?.posts ?? []).filter(FILTERS[args.post_filter ?? 'ALL']);
      const size = Math.min(Math.max(args.post_page_size ?? PAGE.default, 1), PAGE.max);
      const page = Math.max(args.post_page ?? 1, 1);
      return {
        ...lookup,
        engagement: analysis?.engagement ?? null,
        profile_signals: analysis?.profile ?? null,
        totals: analysis?.totals ?? null,
        findings: analysis ? socialFindings({ lookup, analysis }, [lead.city, lead.area].filter(Boolean).join(' / ')) : [],
        engine_version: SOCIAL_INTEL_ENGINE_VERSION,
        posts: posts.slice((page - 1) * size, page * size),
        post_total: posts.length,
        post_page: page,
        post_page_size: size,
      };
    },
    marketingSocialIntelHealth(_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) {
      requireRole(ctx, MANAGERS);
      return socialIntelHealth(args.days);
    },
    marketingSocialIntelSettings(_p: unknown, _a: unknown, ctx: GraphQLContext) {
      requireRole(ctx, MANAGERS);
      return loadSocialIntelSettings();
    },
  },
  Mutation: {
    saveMarketingSocialIntelSettings(_p: unknown, args: { input: unknown }, ctx: GraphQLContext) {
      const user = requireRole(ctx, MANAGERS);
      return saveSocialIntelSettings(args.input, user.id);
    },
  },
};
