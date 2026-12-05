import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { googleDriveService } from './googleDrive.service';

/**
 * The Drive manager sits with Reel Studio in the Marketing console: the Drive
 * is where its footage lives. Reading and organising (search, new folders,
 * renames, copies) is for everyone who makes reels; what changes who can open
 * a file or where it lives (share, unshare, move, trash, restore) is for the
 * managers. Every field is an MCP tool too, so the same gates apply to it.
 */
const DRIVE_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'AI_MANAGER'];
const DRIVE_MANAGERS = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'AI_MANAGER'];

type FileArgs = { file: string };

const editor = (ctx: GraphQLContext) => requireRole(ctx, DRIVE_ROLES).id;
const manager = (ctx: GraphQLContext) => requireRole(ctx, DRIVE_MANAGERS).id;

export const googleDriveResolvers = {
  Query: {
    googleDriveStatus: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.status();
    },
    googleDriveSearch: (_p: unknown, args: { input?: unknown }, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.search(args.input);
    },
    googleDriveFile: (_p: unknown, args: FileArgs, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.file(args.file);
    },
    googleDrivePermissions: (_p: unknown, args: FileArgs, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.permissions(args.file);
    },
    googleSharedDrives: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.sharedDrives();
    },
  },
  Mutation: {
    createGoogleDriveFolder: (_p: unknown, args: { name: string; parent: string }, ctx: GraphQLContext) =>
      googleDriveService.createFolder(args.name, args.parent, editor(ctx)),
    renameGoogleDriveFile: (_p: unknown, args: FileArgs & { name: string }, ctx: GraphQLContext) =>
      googleDriveService.rename(args.file, args.name, editor(ctx)),
    copyGoogleDriveFile: (
      _p: unknown,
      args: FileArgs & { name?: string | null; to_folder?: string | null },
      ctx: GraphQLContext
    ) => googleDriveService.copy(args.file, args.name, args.to_folder, editor(ctx)),
    moveGoogleDriveFile: (_p: unknown, args: FileArgs & { to_folder: string }, ctx: GraphQLContext) =>
      googleDriveService.move(args.file, args.to_folder, manager(ctx)),
    shareGoogleDriveFile: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) =>
      googleDriveService.share(args.input, manager(ctx)),
    removeGoogleDrivePermission: (_p: unknown, args: FileArgs & { permission_id: string }, ctx: GraphQLContext) =>
      googleDriveService.removePermission(args.file, args.permission_id, manager(ctx)),
    trashGoogleDriveFile: (_p: unknown, args: FileArgs, ctx: GraphQLContext) =>
      googleDriveService.setTrashed(args.file, true, manager(ctx)),
    restoreGoogleDriveFile: (_p: unknown, args: FileArgs, ctx: GraphQLContext) =>
      googleDriveService.setTrashed(args.file, false, manager(ctx)),
  },
};
