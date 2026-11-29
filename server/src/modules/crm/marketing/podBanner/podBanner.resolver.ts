import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { podBannerService } from './podBanner.service';
import { EDIT_ROLES, READ_ROLES, type PodBannerSize } from './podBanner.types';

type Ctx = GraphQLContext;

/**
 * Marketing › Banners. Everyone in marketing reads banners and looks pods
 * up; editors and managers make, change and delete them — nothing here posts
 * anything, so editors need no approval. The gate is here, whatever a page or
 * an MCP client shows.
 */
export const podBannerResolvers = {
  Query: {
    podBannersTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return podBannerService.table(args.query);
    },
    podBanner: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return podBannerService.get(args.id);
    },
    podBannerTarget: (_p: unknown, args: { link: string }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return podBannerService.target(args.link);
    },
    podBannerCanvas: (_p: unknown, args: { size: PodBannerSize }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return podBannerService.canvas(args.size);
    },
  },
  Mutation: {
    createPodBanner: (_p: unknown, args: { input: unknown }, ctx: Ctx) => podBannerService.create(args.input, requireRole(ctx, EDIT_ROLES)),
    designPodBanner: (_p: unknown, args: { input: unknown }, ctx: Ctx) => podBannerService.design(args.input, requireRole(ctx, EDIT_ROLES)),
    updatePodBanner: (_p: unknown, args: { id: string; input: unknown }, ctx: Ctx) => podBannerService.update(args.id, args.input, requireRole(ctx, EDIT_ROLES)),
    updatePodBannerDesign: (_p: unknown, args: { id: string; design_json: string }, ctx: Ctx) =>
      podBannerService.updateDesign(args.id, args.design_json, requireRole(ctx, EDIT_ROLES)),
    deletePodBanner: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, EDIT_ROLES);
      return podBannerService.remove(args.id);
    },
  },
};
