import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { uploadMetaFromContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { mediaAssetService } from './mediaAsset.service';
import { mediaFolderService } from './mediaFolder.service';
import { EDIT_ROLES, READ_ROLES, type MediaAssetStore } from './mediaAsset.types';

type Ctx = GraphQLContext;

/**
 * Marketing › Media Library: files and folders. Everyone in marketing reads
 * it — including what a linked Drive folder holds; editors and managers add,
 * change, move and remove files and folders (the same people who make
 * banners). The gate is here, whatever a page or an MCP client shows.
 */
export const mediaAssetResolvers = {
  Query: {
    mediaAssetsTable: (_p: unknown, args: { query?: TableQueryInput | null; folder_id?: string | null; storage?: MediaAssetStore | null }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaAssetService.table(args.query, { folder_id: args.folder_id, storage: args.storage });
    },
    mediaAsset: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaAssetService.get(args.id);
    },
    mediaLibraryBrowse: (_p: unknown, args: { folder_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaFolderService.browse(args.folder_id);
    },
    mediaFolder: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaFolderService.get(args.id);
    },
    mediaLibraryDriveFolder: (_p: unknown, args: { folder_id: string; drive_folder_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaFolderService.driveFolder(args.folder_id, args.drive_folder_id);
    },
    mediaLibraryDriveStatus: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, READ_ROLES);
      return mediaFolderService.driveStatus();
    },
  },
  Mutation: {
    addMediaAsset: (_p: unknown, args: { input: unknown }, ctx: Ctx) =>
      mediaAssetService.add(args.input, requireRole(ctx, EDIT_ROLES), uploadMetaFromContext(ctx, 'PORTALS', 'IMPORT')),
    updateMediaAsset: (_p: unknown, args: { id: string; input: unknown }, ctx: Ctx) => mediaAssetService.update(args.id, args.input, requireRole(ctx, EDIT_ROLES)),
    moveMediaAssets: (_p: unknown, args: { input: unknown }, ctx: Ctx) => mediaAssetService.move(args.input, requireRole(ctx, EDIT_ROLES)),
    deleteMediaAsset: (_p: unknown, args: { id: string }, ctx: Ctx) => mediaAssetService.remove(args.id, requireRole(ctx, EDIT_ROLES)),
    createMediaFolder: (_p: unknown, args: { input: unknown }, ctx: Ctx) => mediaFolderService.create(args.input, requireRole(ctx, EDIT_ROLES)),
    updateMediaFolder: (_p: unknown, args: { id: string; input: unknown }, ctx: Ctx) => mediaFolderService.update(args.id, args.input, requireRole(ctx, EDIT_ROLES)),
    deleteMediaFolder: (_p: unknown, args: { id: string }, ctx: Ctx) => mediaFolderService.remove(args.id, requireRole(ctx, EDIT_ROLES)),
  },
};
