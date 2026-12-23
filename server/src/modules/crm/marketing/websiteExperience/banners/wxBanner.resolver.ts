import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import { APP_PAGE_ROLES } from '@modules/content/appPage/appPage.access';
import { badInput } from '../shared/wx.errors';
import { allSites } from '../shared/wx.sites';
import type { WxBannerDoc } from './wxBanner.model';
import { wxBannerService } from './wxBanner.service';
import type { BannerKind } from './wxBanner.types';
import { bannerInputSchema } from './wxBanner.validator';

/** The Website portal's seats write the banners, as they write the rest of duncit.com. */
export const WEBSITE_BANNER_ROLES = APP_PAGE_ROLES;

const MIN_DAYS = 7;
const MAX_DAYS = 400;

function daysOf(days: number | null | undefined): number {
  if (days == null) return 30;
  if (!Number.isInteger(days) || days < MIN_DAYS || days > MAX_DAYS) throw badInput('days', `A whole number from ${MIN_DAYS} to ${MAX_DAYS}.`);
  return days;
}

const asRow = (banner: WxBannerDoc) => ({ ...banner, id: String(banner._id) });

export const websiteBannerResolvers = {
  WebsiteBanner: {
    created_at: (banner: WxBannerDoc) => new Date(banner.created_at).toISOString(),
    updated_at: (banner: WxBannerDoc) => new Date(banner.updated_at).toISOString(),
  },
  Query: {
    websiteBanners: (_p: unknown, a: { kind: BannerKind; days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, WEBSITE_BANNER_ROLES);
      return wxBannerService.list(a.kind, daysOf(a.days));
    },
    websiteBannerSites: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, WEBSITE_BANNER_ROLES);
      return allSites().map(({ site, name, pages }) => ({ site, name, pages: pages.map(({ path, label }) => ({ path, label })) }));
    },
  },
  Mutation: {
    createWebsiteBanner: async (_p: unknown, a: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, WEBSITE_BANNER_ROLES);
      return asRow(await wxBannerService.create(await validate(bannerInputSchema, a.input), actor.id));
    },
    updateWebsiteBanner: async (_p: unknown, a: { id: string; input: unknown }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, WEBSITE_BANNER_ROLES);
      return asRow(await wxBannerService.update(a.id, await validate(bannerInputSchema, a.input), actor.id));
    },
    setWebsiteBannerEnabled: async (_p: unknown, a: { id: string; enabled: boolean }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, WEBSITE_BANNER_ROLES);
      return asRow(await wxBannerService.setEnabled(a.id, a.enabled, actor.id));
    },
    setWebsiteBannerPriority: async (_p: unknown, a: { id: string; priority: number }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, WEBSITE_BANNER_ROLES);
      return asRow(await wxBannerService.setPriority(a.id, a.priority, actor.id));
    },
    deleteWebsiteBanner: (_p: unknown, a: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, WEBSITE_BANNER_ROLES);
      return wxBannerService.remove(a.id);
    },
  },
};
