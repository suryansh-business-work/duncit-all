import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { backgroundJobService } from '@modules/platform/backgroundJob/backgroundJob.service';
import { clickstreamAccessAdmin } from '../access/clickstreamAccess.admin';
import { clickstreamActorOf, requireClickstream } from '../access/clickstreamAccess';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { clickstreamScope, type ClickstreamFilterInput } from '../analytics/clickstreamFilter';
import { auditLogs } from '../audit/clickstreamAudit.read';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { DEFAULT_RETENTION } from '../config/clickstreamConfig.defaults';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { presentConfig } from '../config/clickstreamConfig.present';
import { clickstreamConfigService } from '../config/clickstreamConfig.service';
import { getConfigState } from '../config/clickstreamConfig.store';
import { cancelRun, editJob, jobHistory, listJobs, setPaused, toRunPub } from '../scheduler/clickstreamScheduler.admin';
import { runJobNow } from '../scheduler/clickstreamScheduler.service';
import { resourceUsage, storageGrowth, storageOverview } from '../storage/clickstreamStorage';
import { CLICKSTREAM_DATA_TYPES } from './clickstreamDataTypes';
import { deletionStatus, executeDeletion, previewDeletion } from './clickstreamDeletion.service';
import { exportEvents } from './clickstreamExport';

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** GraphQL sends unset fields as null; the validators want them absent. */
const definedOnly = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null && item !== undefined)) as Partial<T>;

type JobInput = { key: string; action?: string | null; reason: string } & Record<string, unknown>;

async function manageJob(input: JobInput, actor: Awaited<ReturnType<typeof requireClickstream>>) {
  const action = input.action ?? 'EDIT';
  if (action === 'PAUSE' || action === 'RESUME') return setPaused(input.key, action === 'PAUSE', input.reason, actor);
  const { action: _action, ...rest } = input;
  const edit = definedOnly(rest);
  if (action === 'ENABLE' || action === 'DISABLE') return editJob({ key: input.key, enabled: action === 'ENABLE', reason: input.reason }, actor);
  if (action !== 'EDIT') throw bad('action must be EDIT, PAUSE, RESUME, ENABLE or DISABLE.');
  if (edit.schedule && typeof edit.schedule === 'object') edit.schedule = definedOnly(edit.schedule as Record<string, unknown>);
  return editJob(edit, actor);
}

export const clickstreamDataResolvers = {
  Query: {
    getClickstreamStorage: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamStorage');
      return storageOverview();
    },
    getClickstreamStorageForecast: async (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamStorageForecast');
      return storageGrowth(args.days ?? 30);
    },
    getClickstreamResourceUsage: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamResourceUsage');
      return resourceUsage();
    },
    listClickstreamDataTypes: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.delete.preview', 'listClickstreamDataTypes');
      return CLICKSTREAM_DATA_TYPES.map((type) => ({ key: type.key, retention: type.retention, description: type.description, field_level: Boolean(type.unset), has_files: Boolean(type.files) }));
    },
    previewClickstreamDelete: async (_p: unknown, args: { input: Record<string, unknown> }, ctx: GraphQLContext) => {
      const actor = await requireClickstream(ctx, 'clickstream.delete.preview', 'previewClickstreamDelete');
      return previewDeletion(definedOnly(args.input), actor);
    },
    getClickstreamDeletionStatus: async (_p: unknown, args: { job_id: string }, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.delete.preview', 'getClickstreamDeletionStatus');
      return deletionStatus(args.job_id);
    },
    exportClickstreamData: async (_p: unknown, args: { filter?: ClickstreamFilterInput | null; format: string; limit?: number | null; reason: string }, ctx: GraphQLContext) => {
      if (args.format !== 'CSV' && args.format !== 'JSON') throw bad('format must be CSV or JSON.');
      if (!args.reason?.trim()) throw bad('Say why you are exporting this.');
      const actor = await requireClickstream(ctx, 'clickstream.export', 'exportClickstreamData');
      if (args.filter?.user_id) await requireClickstream(ctx, 'clickstream.analytics.user.view', 'exportClickstreamData');
      if (!(await isServerFeatureOn('data_export'))) throw new GraphQLError('Data Export is switched off in Clickstream configuration.', { extensions: { code: 'FEATURE_DISABLED' } });
      const result = await exportEvents(clickstreamScope(args.filter), args.format, args.limit ?? 10_000);
      await recordClickstreamAudit({ category: 'EXPORT', action: 'exportClickstreamData', actor, reason: args.reason, scope: { filter: args.filter ?? {}, rows: result.rows, format: args.format } });
      return result;
    },
    getClickstreamRetention: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamRetention');
      const state = await getConfigState();
      return Object.keys(DEFAULT_RETENTION).map((data_type) => ({ data_type, days: state.retention[data_type] ?? DEFAULT_RETENTION[data_type], default_days: DEFAULT_RETENTION[data_type] }));
    },
    listClickstreamSchedulerJobs: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'listClickstreamSchedulerJobs');
      return listJobs();
    },
    getClickstreamJobHistory: async (_p: unknown, args: { job_key?: string | null; status?: string | null; page?: number | null; page_size?: number | null }, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.analytics.global.view', 'getClickstreamJobHistory');
      return jobHistory({ key: args.job_key, status: args.status, page: args.page, page_size: args.page_size });
    },
    getClickstreamAuditLogs: async (
      _p: unknown,
      args: { category?: string | null; actor_id?: string | null; action?: string | null; from?: string | null; to?: string | null; page?: number | null; page_size?: number | null },
      ctx: GraphQLContext
    ) => {
      await requireClickstream(ctx, 'clickstream.audit.view', 'getClickstreamAuditLogs');
      return auditLogs(args);
    },
    getClickstreamAccess: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.config.manage', 'getClickstreamAccess');
      return clickstreamAccessAdmin.overview();
    },
    // What the caller may do, for the console to show only what works — never a refusal of its own.
    myClickstreamAccess: async (_p: unknown, _a: unknown, ctx: GraphQLContext) =>
      clickstreamAccessAdmin.mine(await clickstreamActorOf(requireAuth(ctx), isMcpContext(ctx) ? 'AI' : 'HUMAN')),
  },
  Mutation: {
    manageClickstreamStorageLimits: async (_p: unknown, args: { input: Record<string, unknown>; reason: string }, ctx: GraphQLContext) => {
      const actor = await requireClickstream(ctx, 'clickstream.storage.manage', 'manageClickstreamStorageLimits');
      return presentConfig(await clickstreamConfigService.updateSettings({ quotas: definedOnly(args.input), reason: args.reason }, actor));
    },
    bulkClickstreamDelete: async (_p: unknown, args: { preview_id: string; confirm: boolean; reason: string }, ctx: GraphQLContext) => {
      const actor = await requireClickstream(ctx, 'clickstream.delete.execute', 'bulkClickstreamDelete');
      return executeDeletion(args, actor, requireAuth(ctx));
    },
    cancelClickstreamDeletion: async (_p: unknown, args: { job_id: string }, ctx: GraphQLContext) => {
      const actor = await requireClickstream(ctx, 'clickstream.delete.execute', 'cancelClickstreamDeletion');
      await backgroundJobService.cancel(requireAuth(ctx), args.job_id);
      await recordClickstreamAudit({ category: 'DELETION', action: 'cancelClickstreamDeletion', actor, scope: { job_id: args.job_id } });
      return true;
    },
    updateClickstreamRetention: async (_p: unknown, args: { policies: { data_type: string; days: number }[]; reason: string }, ctx: GraphQLContext) => {
      const actor = await requireClickstream(ctx, 'clickstream.retention.manage', 'updateClickstreamRetention');
      const retention = Object.fromEntries(args.policies.map((policy) => [policy.data_type, policy.days]));
      return presentConfig(await clickstreamConfigService.updateSettings({ retention, reason: args.reason }, actor));
    },
    manageClickstreamScheduler: async (_p: unknown, args: { input: JobInput }, ctx: GraphQLContext) =>
      manageJob(args.input, await requireClickstream(ctx, 'clickstream.scheduler.manage', 'manageClickstreamScheduler')),
    runClickstreamJob: async (_p: unknown, args: { job_key: string; dry_run?: boolean | null }, ctx: GraphQLContext) => {
      const actor = await requireClickstream(ctx, 'clickstream.scheduler.manage', 'runClickstreamJob');
      return toRunPub(await runJobNow(args.job_key, args.dry_run === true, actor));
    },
    cancelClickstreamJobRun: async (_p: unknown, args: { run_id: string }, ctx: GraphQLContext) =>
      cancelRun(args.run_id, await requireClickstream(ctx, 'clickstream.scheduler.manage', 'cancelClickstreamJobRun')),
    saveClickstreamAccess: async (_p: unknown, args: { input: Record<string, unknown> }, ctx: GraphQLContext) =>
      clickstreamAccessAdmin.save(definedOnly(args.input), await requireClickstream(ctx, 'clickstream.config.manage', 'saveClickstreamAccess')),
    removeClickstreamAccess: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) =>
      clickstreamAccessAdmin.remove(args.id, await requireClickstream(ctx, 'clickstream.config.manage', 'removeClickstreamAccess')),
  },
};
