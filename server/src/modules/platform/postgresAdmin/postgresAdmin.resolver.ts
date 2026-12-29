import { getUrlConfigs } from '@config/url-configs';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
// As for MongoDB's backups: one file is every record there is, so only the highest role gets one.
import { TECH_EXEC, TECH_MANAGE } from '../tech/tech.resolver';
import { DOWNLOAD_TTL_SECONDS, downloadPath } from './postgresAdmin.router';
import { postgresAdminService, type PostgresBackupSettingsInput } from './postgresAdmin.service';

interface TableArgs {
  query?: TableQueryInput | null;
}

/** Who may do it, and as whom it is written down. */
const operator = (ctx: GraphQLContext): string => {
  const user = requireRole(ctx, TECH_EXEC);
  return user.email ?? user.id;
};

export const postgresAdminResolvers = {
  Query: {
    postgresStorage: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_MANAGE);
      return postgresAdminService.storage();
    },
    postgresTableSizes: (_p: unknown, args: TableArgs, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_MANAGE);
      return postgresAdminService.tables(args.query);
    },
    postgresBackups: (_p: unknown, args: TableArgs, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.backups(args.query);
    },
    postgresCopies: (_p: unknown, args: TableArgs, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.copies(args.query);
    },
    postgresBackupSettings: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.settings();
    },
    postgresJob: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.job();
    },
  },
  Mutation: {
    runPostgresBackup: (_p: unknown, _args: unknown, ctx: GraphQLContext) => postgresAdminService.runBackup(operator(ctx)),
    savePostgresBackupSettings: (_p: unknown, args: { input: PostgresBackupSettingsInput }, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.saveSettings(args.input);
    },
    deletePostgresBackup: (_p: unknown, args: { name: string }, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.deleteBackup(args.name);
    },
    async requestPostgresBackupDownload(_p: unknown, args: { name: string }, ctx: GraphQLContext) {
      requireRole(ctx, TECH_EXEC);
      const { name } = await postgresAdminService.backup(args.name);
      const { serverUrl } = await getUrlConfigs();
      return { url: `${serverUrl.replace(/\/$/, '')}${downloadPath(name)}`, fileName: name, expiresInSeconds: DOWNLOAD_TTL_SECONDS };
    },
    clonePostgresDatabase: (_p: unknown, args: { input: { name: string; backup?: string | null } }, ctx: GraphQLContext) => postgresAdminService.clone(args.input, operator(ctx)),
    deletePostgresCopy: (_p: unknown, args: { name: string }, ctx: GraphQLContext) => {
      requireRole(ctx, TECH_EXEC);
      return postgresAdminService.deleteCopy(args.name);
    },
  },
};
