import {
  telemetryDeleteIsUnscoped,
  telemetryService,
  type TelemetryDeleteScope,
  type TelemetryDeleteTarget,
} from './telemetry.service';
import type { TableQueryInput } from '@utils/table-query';
import type { GraphQLContext } from '@context';
import { LOGS_READER, requireRole, TESTS_MANAGER } from '@middleware/rbac';
import { describeLogUser } from './telemetryUser';

// Telemetry is managed from the Tests console (it moved there from Tech, whose
// managers keep their access).
const TELEMETRY_READ = ['SUPER_ADMIN', 'TECH_MANAGER', TESTS_MANAGER];
const TELEMETRY_WRITE = ['SUPER_ADMIN', 'TECH_MANAGER', TESTS_MANAGER];
// The Logs console reads the log tables too (plus the settings its GET API
// button takes the feed key from). Bugs and the dashboard stay the Tests console's.
export const LOG_READ = [...TELEMETRY_READ, LOGS_READER];

/**
 * Emptying a whole telemetry collection is not a scoped mistake — nothing
 * restores it. That is narrower than "can triage bugs", so it is held by the
 * one account that answers for the platform (mirrors deleteAllEmailLogs).
 */
const DELETE_ALL_ROLES = ['SUPER_ADMIN'];

/** Looked up at read time — a stored log holds only the id (telemetryUser.ts). */
const describeField =
  (field: 'name' | 'email' | 'phone') =>
  async (user: { id: string }) =>
    (await describeLogUser(user.id))[field] ?? null;

export const telemetryResolvers = {
  TelemetryUser: {
    name: describeField('name'),
    email: describeField('email'),
    phone: describeField('phone'),
  },
  Query: {
    telemetrySettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return telemetryService.getSettings();
    },
    telemetryDashboard: (_p: unknown, args: { range_days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, TELEMETRY_READ);
      return telemetryService.dashboard(args.range_days);
    },
    telemetryLogsTable: (
      _p: unknown,
      args: { query?: TableQueryInput | null },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, LOG_READ);
      return telemetryService.logsTable(args.query);
    },
    telemetryLog: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, LOG_READ);
      return telemetryService.telemetryLog(args.id);
    },
    bugsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, TELEMETRY_READ);
      return telemetryService.bugsTable(args.query);
    },
    bug: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, TELEMETRY_READ);
      return telemetryService.bug(args.id);
    },
    bugOccurrences: (
      _p: unknown,
      args: { bug_id: string; limit?: number | null },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, TELEMETRY_READ);
      return telemetryService.bugOccurrences(args.bug_id, args.limit);
    },
    bugsExport: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, TELEMETRY_READ);
      return telemetryService.bugsExport();
    },
    telemetryLogsExport: (
      _p: unknown,
      args: { level?: string | null; limit?: number | null },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, LOG_READ);
      return telemetryService.logsExport(args.level, args.limit);
    },
    telemetryDeleteCount: (
      _p: unknown,
      args: { target: TelemetryDeleteTarget; scope: TelemetryDeleteScope },
      ctx: GraphQLContext,
    ) => {
      requireRole(ctx, TELEMETRY_READ);
      return telemetryService.telemetryDeleteCount(args.target, args.scope);
    },
  },
  Mutation: {
    updateTelemetrySettings: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, TELEMETRY_WRITE);
      return telemetryService.updateSettings(args.input as Parameters<
        typeof telemetryService.updateSettings
      >[0]);
    },
    updateBugStatus: (
      _p: unknown,
      args: { bug_id: string; status: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireRole(ctx, TELEMETRY_WRITE);
      return telemetryService.updateBugStatus(args.bug_id, args.status, user.id);
    },
    deleteBugs: (_p: unknown, args: { ids: string[] }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, TELEMETRY_WRITE);
      return telemetryService.deleteBugs(args.ids, actor);
    },
    /**
     * The role a delete needs is decided by WHAT IT COVERS, not by which button
     * sent it: anything narrowed — ticked rows, a filtered view, a date window —
     * is triage, and only a scope that narrows nothing is the unrecoverable act
     * DELETE_ALL_ROLES guards. The predicate comes from the same function that
     * builds the filter, so the gate and the delete can never read the scope
     * differently.
     */
    deleteTelemetryRecords: (
      _p: unknown,
      args: { target: TelemetryDeleteTarget; scope: TelemetryDeleteScope },
      ctx: GraphQLContext,
    ) => {
      const actor = requireRole(ctx, TELEMETRY_WRITE);
      if (telemetryDeleteIsUnscoped(args.target, args.scope)) requireRole(ctx, DELETE_ALL_ROLES);
      return telemetryService.deleteTelemetryRecords(args.target, args.scope, actor);
    },
    importBugs: (
      _p: unknown,
      args: { bugs: Parameters<typeof telemetryService.importBugs>[0] },
      ctx: GraphQLContext,
    ) => {
      const actor = requireRole(ctx, TELEMETRY_WRITE);
      return telemetryService.importBugs(args.bugs, actor);
    },
    importTelemetryLogs: (
      _p: unknown,
      args: { logs: Parameters<typeof telemetryService.importLogs>[0] },
      ctx: GraphQLContext,
    ) => {
      const actor = requireRole(ctx, TELEMETRY_WRITE);
      return telemetryService.importLogs(args.logs, actor);
    },
    /**
     * Rotating the feed key is not a scoped mistake either: every copied URL
     * — a monitor, a script, somebody's bookmark — dies the moment it lands.
     * Same reasoning as an unscoped delete, so the same single account holds it.
     */
    rotateTelemetryApiKey: (_p: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, DELETE_ALL_ROLES);
      return telemetryService.rotatePublicApiKey(actor);
    },
  },
};
