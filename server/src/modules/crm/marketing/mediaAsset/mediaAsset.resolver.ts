import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { mediaAssetService } from './mediaAsset.service';
import { EDIT_ROLES, READ_ROLES } from './mediaAsset.types';

type Ctx = GraphQLContext;

/**
 * Marketing › Media Library. Everyone in marketing reads it; editors and
 * managers add, change and remove images (the same people who make banners).
 * The gate is here, whatever a page or an MCP client shows.
 */
export const mediaAssetResolvers = {
  Query: {
    mediaAssetsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaAssetService.table(args.query);
    },
    mediaAsset: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaAssetService.get(args.id);
    },
  },
  Mutation: {
    addMediaAsset: (_p: unknown, args: { input: unknown }, ctx: Ctx) => mediaAssetService.add(args.input, requireRole(ctx, EDIT_ROLES)),
    updateMediaAsset: (_p: unknown, args: { id: string; input: unknown }, ctx: Ctx) => mediaAssetService.update(args.id, args.input, requireRole(ctx, EDIT_ROLES)),
    deleteMediaAsset: (_p: unknown, args: { id: string }, ctx: Ctx) => mediaAssetService.remove(args.id, requireRole(ctx, EDIT_ROLES)),
  },
};
