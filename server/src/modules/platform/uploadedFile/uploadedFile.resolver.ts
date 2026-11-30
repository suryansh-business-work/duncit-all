import type { GraphQLContext } from '@context';
import { UPLOADS_READ, UPLOADS_WRITE, requireAuth, requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import type { MediaStoreName, MediaVisibility, UploadStorage } from '@modules/platform/upload/mediaStore';
import { uploadedFileService } from './uploadedFile.service';
import { uploadsDashboard } from './uploadedFile.dashboard';
import { uploadsBrowse } from './uploadedFile.browse';
import { backfillUploadedFiles } from './uploadedFile.backfill';
import { importUploadFromUrl } from './uploadedFile.import';
import { uploadMetaFromContext } from './uploadedFile.origin';
import { uploadFileContent } from './uploadedFile.content';
import { uploadSessionService } from './uploadSession.service';

/** Where a managed upload is kept and who may open it, as the schema takes it. */
interface KeepArgs {
  folder?: string | null;
  storage?: UploadStorage | null;
  visibility?: MediaVisibility | null;
  description?: string | null;
}

/**
 * The Uploads portal (uploads.duncit.com) and its MCP tools. Reading is the
 * console's seat plus Tech's; acting on a file is the console's own. An upload
 * link is what getImagekitAuth already hands every signed-in person, in a shape
 * a script can use — choosing the store or a private file is the console's own.
 */

/** Any signed-in person may ask for a plain link; picking where it is kept, or that it is private, is the operators'. */
function linkUser(ctx: GraphQLContext, args: KeepArgs) {
  const plain = (args.storage ?? 'AUTO') === 'AUTO' && (args.visibility ?? 'PUBLIC') === 'PUBLIC';
  return plain ? requireAuth(ctx) : requireRole(ctx, UPLOADS_WRITE);
}

const keep = (args: KeepArgs) => ({
  folder: args.folder,
  storage: args.storage,
  visibility: args.visibility,
  description: args.description,
});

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
    uploadSession: (_p: unknown, args: { upload_id: string }, ctx: GraphQLContext) =>
      uploadSessionService.status(args.upload_id, requireAuth(ctx).id),
    uploadedFileAccessLink: (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      uploadedFileService.accessLink(args.id, requireRole(ctx, UPLOADS_READ).id),
  },
  Mutation: {
    createUploadLink: (
      _p: unknown,
      args: KeepArgs & { file_name?: string | null; mime_type?: string | null; surface?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = linkUser(ctx, args);
      return uploadSessionService.createLink({
        ...keep(args),
        userId: user.id,
        fileName: args.file_name,
        mimeType: args.mime_type,
        surface: args.surface,
        meta: uploadMetaFromContext(ctx, args.surface),
      });
    },
    uploadFileContent: (
      _p: unknown,
      args: KeepArgs & { file_base64: string; file_name: string; mime_type?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return uploadFileContent({
        ...keep(args),
        base64: args.file_base64,
        fileName: args.file_name,
        mimeType: args.mime_type,
        userId: user.id,
        meta: uploadMetaFromContext(ctx, 'PORTALS'),
      });
    },
    startChunkedUpload: (
      _p: unknown,
      args: KeepArgs & { file_name: string; total_chunks: number; mime_type?: string | null; checksum_sha256?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return uploadSessionService.startChunked({
        ...keep(args),
        userId: user.id,
        fileName: args.file_name,
        mimeType: args.mime_type,
        totalChunks: args.total_chunks,
        checksum: args.checksum_sha256,
        surface: 'PORTALS',
        meta: uploadMetaFromContext(ctx, 'PORTALS'),
      });
    },
    uploadFileChunk: (_p: unknown, args: { upload_id: string; chunk_index: number; chunk_base64: string }, ctx: GraphQLContext) =>
      uploadSessionService.addChunk({
        uploadId: args.upload_id,
        index: args.chunk_index,
        base64: args.chunk_base64,
        userId: requireRole(ctx, UPLOADS_WRITE).id,
      }),
    completeChunkedUpload: (_p: unknown, args: { upload_id: string }, ctx: GraphQLContext) =>
      uploadSessionService.completeChunked(args.upload_id, requireRole(ctx, UPLOADS_WRITE).id),
    cancelChunkedUpload: (_p: unknown, args: { upload_id: string }, ctx: GraphQLContext) =>
      uploadSessionService.cancelChunked(args.upload_id, requireRole(ctx, UPLOADS_WRITE).id),
    importUploadFromUrl: (_p: unknown, args: KeepArgs & { url: string; file_name?: string | null }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, UPLOADS_WRITE);
      return importUploadFromUrl({
        ...keep(args),
        url: args.url,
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
