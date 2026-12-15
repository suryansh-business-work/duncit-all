import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import type { TableQueryInput } from '@utils/table-query';
import { isCallProvider, providerOfLog } from '../call.provider';
import { callEventService } from '../events/callEvent.service';
import { callLogsTable, callStats, refreshCallCost, vobizAccount, vobizCallRecord, vobizCallRecords, vobizLiveCallStatus } from './callConsole.service';

/**
 * Who reads the Calls section: the Communications console's managers, the CRM
 * managers whose calls these are, and Super Admins. Reading the Vobiz balance
 * spends nothing; refreshing a cost only re-reads Vobiz.
 */
export const CALL_CONSOLE_ROLES = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'CRM_MANAGER'];

export const crmCallConsoleResolvers = {
  Query: {
    crmCallLogsTable: (_p: unknown, args: { query?: TableQueryInput | null; provider?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return callLogsTable(args.query, isCallProvider(args.provider) ? args.provider : null);
    },
    crmCallStats: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return callStats(args.days);
    },
    crmCallEvents: (_p: unknown, args: { log_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return callEventService.forLog(args.log_id);
    },
    crmCallEventsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return callEventService.table(args.query);
    },
    vobizAccount: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return vobizAccount();
    },
    vobizCallRecords: (
      _p: unknown,
      args: Parameters<typeof vobizCallRecords>[0],
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return vobizCallRecords(args);
    },
    vobizCallRecord: (_p: unknown, args: { call_uuid: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return vobizCallRecord(args.call_uuid);
    },
    vobizLiveCallStatus: (_p: unknown, args: { call_uuid: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      return vobizLiveCallStatus(args.call_uuid);
    },
  },
  Mutation: {
    refreshCrmCallCost: async (_p: unknown, args: { log_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CALL_CONSOLE_ROLES);
      const log = await communicationLogService.get(args.log_id).catch(() => null);
      if (log?.type !== 'CALL') throw new GraphQLError('Call not found', { extensions: { code: 'NOT_FOUND' } });
      if (providerOfLog(await communicationLogService.getMetadata(args.log_id)) !== 'VOBIZ') {
        throw new GraphQLError('Only Vobiz calls have a cost to read', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      return refreshCallCost(args.log_id);
    },
  },
};
