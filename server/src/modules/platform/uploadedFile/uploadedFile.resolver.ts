import type { GraphQLContext } from '@context';
import { UPLOADS_READ, UPLOADS_WRITE, requireAuth, requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import type { MediaStoreName } from '@modules/platform/upload/mediaStore';
import { uploadedFileService } from './uploadedFile.service';
import { uploadsDashboard } from './uploadedFile.dashboard';
import { uploadsBrowse } from './uploadedFile.browse';
import { backfillUploadedFiles } from './uploadedFile.backfill';
import { importUploadFromUrl } from './uploadedFile.import';
import { uploadMetaFromContext } from './uploadedFile.origin';

/**
 * The Uploads portal (uploads.duncit.com) and its MCP tools. Reading is the
 * console's seat plus Tech's; acting on a file is the console's own. An upload
 * link is what getImagekitAuth already hands every signed-in person, in a shape
 * a script can use.
 */

/** Who did it and from where, for a write's history row. */
function who(ctx: GraphQLContext, actorId: string) {
  const { origin, surface } = uploadMetaFromContext(ctx);
  return { actorId, origin, surface };
}

export const uploadedFileResolvers = {
  Query: {
    uploadedFilesTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, UPLOADS_READ);
      return uploadedFileService.table(args.query);
    },
    uploadedFile: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, UPLOADS_READ);
      return uploadedFileService.detail(args.id);
    },
    uploadsDashboard: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, UPLOADS_READ);
      return uploadsDashboard(args.days);
    },
    uploadsBrowse: (
      _p: unknown,
      args: { path?: string | null; store?: MediaStoreName | null; search?: string | null; limit?: number | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, UPLOADS_READ);
      return uploadsBrowse(args);
    },
  },
  Mutation: {
    createUploadLink: (
      _p: unknown,
      args: { folder?: string | null; file_name?: string | null; surface?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return uploadedFileService.createUploadLink({
        userId: user.id,
        folder: args.folder,
        fileName: args.file_name,
        surface: args.surface,
        meta: uploadMetaFromContext(ctx, args.surface),
      });
    },
    importUploadFromUrl: (
      _p: unknown,
      args: { url: string; folder?: string | null; file_name?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return importUploadFromUrl({
        url: args.url,
        folder: args.folder,
        fileName: args.file_name,
        userId: user.id,
        meta: uploadMetaFromContext(ctx, 'PORTALS', 'IMPORT'),
      });
    },
    deleteUploadedFile: (_p: unknown, args: { id: string; reason: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return uploadedFileService.remove(args.id, args.reason, who(ctx, user.id));
    },
    rescanUploadedFile: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return uploadedFileService.rescan(args.id, who(ctx, user.id));
    },
    backfillUploadedFiles: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return backfillUploadedFiles(user.id);
    },
  },
};
