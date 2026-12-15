import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { FINANCE_READER, hasRole, requireRole } from '@middleware/rbac';
import { consoleEditors } from '@modules/portals/console-access';
import type { TableQueryInput } from '@utils/table-query';
import { BRAND_REVIEW } from '@modules/venues/ecommBrand/ecommBrand.roles';
import { loadBankRecord, type BankRecordSource } from './bankCheck.records';
import { recordBankCheckStatus, refreshRecordBankCheck, startRecordBankCheck } from './bankCheck.service';
import { bankCheckDetail, bankChecksTable } from './bankCheck.queries';

/**
 * The Finance list is for Finance seats. A record's own check is for whoever may
 * edit that record in its console, Finance, or the record's owner — the account
 * is theirs.
 */
const FINANCE_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'FINANCE_MANAGER'];
const FINANCE_READ = [...FINANCE_RW, FINANCE_READER];

const RECORD_EDITORS: Record<BankRecordSource, readonly string[]> = {
  HOST: consoleEditors('HOST'),
  VENUE: consoleEditors('VENUE'),
  ECOMM_BRAND: BRAND_REVIEW,
  CLUB_ADMIN: consoleEditors('CLUB_ADMIN'),
};

interface RecordArgs {
  source: BankRecordSource;
  record_id: string;
}

/** The signed-in user, once they may act on this record's payout account. */
async function assertRecordAccess(ctx: GraphQLContext, args: RecordArgs, extraRoles: readonly string[]) {
  const user = ctx.user;
  if (!user) throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
  if (hasRole(user, [...RECORD_EDITORS[args.source], ...extraRoles])) return user;
  const record = await loadBankRecord(args.source, args.record_id);
  // A missing record reads the same as someone else's, so ids cannot be probed.
  if (String(record?.ownerUserId) !== user.id) {
    throw new GraphQLError('You cannot verify this account', { extensions: { code: 'FORBIDDEN' } });
  }
  return user;
}

export const bankCheckResolvers = {
  Query: {
    bankChecksTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return bankChecksTable(args.query);
    },
    bankCheck: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return bankCheckDetail(args.id);
    },
    recordBankCheck: async (_p: unknown, args: RecordArgs, ctx: GraphQLContext) => {
      await assertRecordAccess(ctx, args, FINANCE_READ);
      return recordBankCheckStatus(args.source, args.record_id);
    },
  },
  Mutation: {
    startRecordBankCheck: async (_p: unknown, args: RecordArgs, ctx: GraphQLContext) => {
      const user = await assertRecordAccess(ctx, args, FINANCE_RW);
      return startRecordBankCheck(args.source, args.record_id, user.id);
    },
    refreshRecordBankCheck: async (_p: unknown, args: RecordArgs, ctx: GraphQLContext) => {
      await assertRecordAccess(ctx, args, FINANCE_RW);
      return refreshRecordBankCheck(args.source, args.record_id);
    },
  },
};
