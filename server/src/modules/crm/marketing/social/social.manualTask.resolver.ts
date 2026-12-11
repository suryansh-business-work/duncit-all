import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import type { ManualTaskStatus } from './social.manualTask.model';
import { manualTasks } from './social.manualTasks';

/**
 * Manual Instagram tasks: everyone who works the social accounts reads, adds
 * and closes them; deleting one is a manager's, since it drops the record of
 * what was (or was not) done. Checked here, on the server.
 */
const TASK_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];
const TASK_DELETE_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];

type Ctx = GraphQLContext;

export const manualTaskQueries = {
  socialManualTasksTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
    requireRole(ctx, TASK_ROLES);
    return manualTasks.table(args.query);
  },
};

export const manualTaskMutations = {
  createSocialManualTask: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
    const user = requireRole(ctx, TASK_ROLES);
    return manualTasks.create(args.input, user.id);
  },
  setSocialManualTaskStatus: (_p: unknown, args: { id: string; status: ManualTaskStatus; note?: string | null }, ctx: Ctx) => {
    const user = requireRole(ctx, TASK_ROLES);
    return manualTasks.setStatus(args.id, args.status, args.note, user.id);
  },
  deleteSocialManualTask: (_p: unknown, args: { id: string }, ctx: Ctx) => {
    requireRole(ctx, TASK_DELETE_ROLES);
    return manualTasks.remove(args.id);
  },
};
