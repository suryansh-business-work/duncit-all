import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import type { TableQueryInput } from '@utils/table-query';
import { careerSettingsService } from './careerSettings.service';
import { adminJobPostService } from './jobPost.admin.service';
import { publicJobPostService } from './jobPost.public.service';
import { careerSettingsInputSchema, jobPostInputSchema } from './jobPost.validator';

/** Who may see and who may change careers — the Website portal's own two sets. */
const READ_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'WEBSITE_MANAGER'];
const WRITE_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'WEBSITE_MANAGER'];

export const careersResolvers = {
  Query: {
    publicJobPosts: () => publicJobPostService.list(),
    publicJobPost: (_p: unknown, args: { slug: string }) => publicJobPostService.bySlug(args.slug),
    publicCareerSettings: () => publicJobPostService.publicSettings(),
    jobPostsTable: (_p: unknown, args: { query?: TableQueryInput }, ctx: GraphQLContext) => {
      requireRole(ctx, READ_ROLES);
      return adminJobPostService.table(args.query);
    },
    jobPost: (_p: unknown, args: { job_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, READ_ROLES);
      return adminJobPostService.get(args.job_id);
    },
    careerSettings: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, READ_ROLES);
      return careerSettingsService.get();
    },
  },
  Mutation: {
    createJobPost: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, WRITE_ROLES);
      return adminJobPostService.create(await validate(jobPostInputSchema, args.input));
    },
    updateJobPost: async (_p: unknown, args: { job_id: string; input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, WRITE_ROLES);
      const data = await validate(jobPostInputSchema, args.input);
      return adminJobPostService.update(args.job_id, data, new Set(Object.keys(args.input as object)));
    },
    updateCareerSettings: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, WRITE_ROLES);
      const data = await validate(careerSettingsInputSchema, args.input);
      return careerSettingsService.update(data, user.id);
    },
    recordJobPostView: (_p: unknown, args: { job_id: string; first_view?: boolean | null }) =>
      publicJobPostService.recordView(args.job_id, args.first_view === true),
  },
};
