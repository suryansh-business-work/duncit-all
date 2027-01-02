import { walletService } from './wallet.service';
import {
  walletStatementService,
  type WalletStatementFormat,
  type WalletStatementInput,
} from './walletStatement.service';
import type { IMinWithdrawal } from '@modules/finance/finance/finance.model';
import type { GraphQLContext } from '@context';
import { FINANCE_READER, requireAuth, requireRole } from '@middleware/rbac';
import { assertPlatformFinanceWrite, assertPodFinanceScope, assertUserFinanceScope } from '../financeScope';
import type { TableQueryInput } from '@utils/table-query';
import { parseCycleReason, writePayoutCycle } from './payoutCycle.service';
import { userPayoutCyclesTable } from './userPayoutCycles.service';
import { myPayoutAccounts } from './withdrawal.account';
import { onHoldAmount, payoutStatementFile, pendingPayoutsAmount } from './walletEntries.service';
import { financeTargets } from '../financeScope.targets';
import { actorFor } from '@modules/finance/payout/payout.audit';
import { reviewWithdrawalLegacy } from '@modules/finance/payout/withdrawal.legacy';

// Same set updateFinanceSettings guards the finance singleton with — the
// withdrawal minimums live on that singleton, so they answer to the same roles.
const FINANCE_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'FINANCE_MANAGER'];
// The Finance console's reads — the analyst seat reads them, never writes.
const FINANCE_READ = [...FINANCE_RW, FINANCE_READER];

export const walletResolvers = {
  // Only ever the caller's own wallet (myWallet, setMyPayoutCycle), so these
  // read the signed-in user and are worked out only when a client asks.
  Wallet: {
    on_hold_amount: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => onHoldAmount(requireAuth(ctx).id),
    pending_payouts_amount: async (_p: unknown, _a: unknown, ctx: GraphQLContext) =>
      pendingPayoutsAmount(requireAuth(ctx).id),
    verified_payout_accounts: async (_p: unknown, _a: unknown, ctx: GraphQLContext) =>
      myPayoutAccounts(requireAuth(ctx).id),
  },
  Query: {
    myWallet: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return walletService.getMyWallet(user.id);
    },
    myWalletTransactions: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return walletService.listTransactions(user.id);
    },
    myWithdrawals: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return walletService.listMyWithdrawals(user.id);
    },
    // Owner-scoped by construction: both read the ledger of `ctx.user.id` and
    // take no user argument, so there is no id for a caller to swap.
    myWalletStatement: async (_p: unknown, args: { input: WalletStatementInput }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return walletStatementService.statement(user.id, args.input);
    },
    myWalletStatementFile: async (
      _p: unknown,
      args: { input: WalletStatementInput; format: WalletStatementFormat },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      return walletStatementService.file(user.id, args.input, args.format);
    },
    myPayoutStatementFile: async (_p: unknown, args: { transaction_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return payoutStatementFile(user.id, args.transaction_id);
    },
    withdrawalRequests: async (_p: unknown, args: { status?: string }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return walletService.listAllWithdrawals(args.status);
    },
    withdrawalRequestsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return walletService.withdrawalsTable(args.query);
    },
    podWithdrawalGroupsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return walletService.podWithdrawalGroupsTable(args.query);
    },
    podWithdrawalSummary: async (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return walletService.podWithdrawalSummary(args.pod_id);
    },
    podWithdrawalsTable: async (
      _p: unknown,
      args: { pod_id: string; query?: any },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, FINANCE_READ);
      return walletService.podWithdrawalsTable(args.pod_id, args.query);
    },
    withdrawalMinimums: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return walletService.getWithdrawalMinimums();
    },
    // Owner-scoped: the caller's own accounts only, numbers masked.
    myPayoutAccounts: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return myPayoutAccounts(user.id);
    },
    userPayoutCyclesTable: async (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return userPayoutCyclesTable(args.query);
    },
  },
  Mutation: {
    requestWithdrawal: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return walletService.requestWithdrawal(user.id, args.input);
    },
    reviewWithdrawal: async (
      _p: unknown,
      args: { withdrawal_id: string; input: { status: string; reason?: string } },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, FINANCE_RW);
      // Paying out a withdrawal pays for every pod it draws on — a city admin
      // may only when each of those pods is in their city.
      await assertPodFinanceScope(ctx, FINANCE_RW, () => financeTargets.withdrawal(args.withdrawal_id));
      // Deprecated in favour of decideWithdrawal; kept so older portal builds keep working.
      return reviewWithdrawalLegacy(args.withdrawal_id, args.input.status, args.input.reason, await actorFor(user));
    },
    updateWithdrawalMinimums: async (
      _p: unknown,
      args: { input: Partial<IMinWithdrawal> },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, FINANCE_RW);
      assertPlatformFinanceWrite(ctx, FINANCE_RW);
      return walletService.updateWithdrawalMinimums(args.input);
    },
    setMyPayoutCycle: async (_p: unknown, args: { mode?: string | null }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return walletService.setMyPayoutCycle(user.id, args.mode);
    },
    setUserPayoutCycle: async (
      _p: unknown,
      args: { user_id: string; mode?: string | null; reason: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, FINANCE_RW);
      // A city admin changes the cycle of people in their own city only.
      await assertUserFinanceScope(ctx, FINANCE_RW, args.user_id);
      const reason = parseCycleReason(args.reason);
      const choice = await writePayoutCycle(args.user_id, args.mode, reason);
      return { user_id: args.user_id, payout_mode_choice: choice };
    },
  },
};
