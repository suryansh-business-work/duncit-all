import { uploadSettingService, type UpdateUploadSettingInput } from './uploadSetting.service';
import type { GraphQLContext } from '@context';
import { UPLOADS_MANAGER, requireAuth, requireRole } from '@middleware/rbac';

// Same access split as the settings module: any admin portal role can read,
// only platform owners can write. The Upload Settings pages live in the Uploads
// console now, so its own seat reads and writes them too.
const ADMIN_READ = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'TECH_MANAGER', UPLOADS_MANAGER];
const ADMIN_WRITE = ['SUPER_ADMIN', 'TECH_MANAGER', UPLOADS_MANAGER];

export const uploadSettingResolvers = {
  Query: {
    uploadSettings: (_p: unknown, args: { surface: string }, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return uploadSettingService.get(args.surface);
    },
    allUploadSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_READ);
      return uploadSettingService.list();
    },
  },
  Mutation: {
    updateUploadSettings: (
      _p: unknown,
      args: { surface: string; input: UpdateUploadSettingInput },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, ADMIN_WRITE);
      return uploadSettingService.update(args.surface, args.input);
    },
  },
};
