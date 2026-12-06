import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { uploadMetaFromContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { googleDriveAccounts } from './googleDrive.accounts';
import { accountRef, loginHint } from './googleDrive.inputs';
import { googleDriveService } from './googleDrive.service';
import { validate } from '@utils/validate';

/**
 * The Drive manager sits with Reel Studio in the Marketing console: the Drive
 * is where its footage lives. Reading and organising (search, new folders,
 * renames, copies) is for everyone who makes reels; what changes who can open
 * a file or where it lives (share, unshare, move, trash, restore) is for the
 * managers, and so is which Google account Drive is reached as (connect,
 * default, disconnect): that decides whose whole Drive everyone here works in.
 * Importing into the Media Library also needs the library's own edit right.
 * Every field is an MCP tool too, so the same gates apply to it.
 */
const DRIVE_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'AI_MANAGER'];
const DRIVE_MANAGERS = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'AI_MANAGER'];
/** DRIVE_ROLES that may also add to the Media Library (its EDIT_ROLES). */
const IMPORT_ROLES = ['SUPER_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];

type FileArgs = { file: string };
type PageArgs = { kind?: string | null; page_size?: number | null; page_token?: string | null };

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
    googleDriveAccounts: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveAccounts.list();
    },
    googleDriveMyDrive: (_p: unknown, args: PageArgs, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.search({ ...args, scope: 'MY_DRIVE' });
    },
    googleDriveSharedWithMe: (_p: unknown, args: PageArgs, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.search({ ...args, scope: 'SHARED_WITH_ME' });
    },
    googleDriveFolderTree: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.folderTree(args.input);
    },
    googleDriveMediaStats: (_p: unknown, args: { input?: unknown }, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.mediaStats(args.input);
    },
    googleDriveDuplicates: (_p: unknown, args: { input?: unknown; max_groups?: unknown }, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.duplicates(args.input, args.max_groups);
    },
    googleDriveStorage: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.storage();
    },
    googleDriveDiagnostics: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      editor(ctx);
      return googleDriveService.diagnostics();
    },
  },
  Mutation: {
    // The role is checked before anything is awaited, so a refusal is thrown like every other field's.
    startGoogleDriveConnect: (_p: unknown, args: { login_hint?: string | null }, ctx: GraphQLContext) => {
      const actorId = manager(ctx);
      return validate(loginHint, args.login_hint).then((hint) => googleDriveAccounts.connectUrl(actorId, hint));
    },
    setGoogleDriveDefaultAccount: (_p: unknown, args: { account: string }, ctx: GraphQLContext) => {
      const actorId = manager(ctx);
      return validate(accountRef, args.account).then((account) => googleDriveAccounts.setDefault(account, actorId));
    },
    disconnectGoogleDriveAccount: (_p: unknown, args: { account_id: string }, ctx: GraphQLContext) => {
      const actorId = manager(ctx);
      return validate(accountRef, args.account_id).then((id) => googleDriveAccounts.disconnect(id, actorId));
    },
    uploadGoogleDriveFile: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => googleDriveService.upload(args.input, editor(ctx)),
    importGoogleDriveFilesToMediaLibrary: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) =>
      googleDriveService.importToMediaLibrary(args.input, requireRole(ctx, IMPORT_ROLES).id, uploadMetaFromContext(ctx, 'PORTALS', 'IMPORT')),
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
