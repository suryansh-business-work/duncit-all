import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { FINANCE_READER, requireRole } from '@middleware/rbac';
import { assertPlatformFinanceWrite, isScopedOnly } from '../financeScope';
import { taxDeductionReport, taxDeductionReportFile } from './taxDeduction.report';
import {
  getTaxDeductionSettings,
  updateTaxDeductionSettings,
  type TaxDeductionSettingsInput,
} from './taxDeduction.settings';

const ADMIN_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'FINANCE_MANAGER'];
const FINANCE_READ = [...ADMIN_RW, FINANCE_READER];

/** The report names every payee on the platform, so a city-bound admin cannot read it. */
function requirePlatformReader(ctx: GraphQLContext): void {
  const user = requireRole(ctx, FINANCE_READ);
  if (isScopedOnly(user, FINANCE_READ)) {
    throw new GraphQLError('Only Finance or a super admin can read platform-wide tax records', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

export const taxDeductionResolvers = {
  Query: {
    taxDeductionSettings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return getTaxDeductionSettings();
    },
    taxDeductionReport: async (_p: unknown, args: { month: string }, ctx: GraphQLContext) => {
      requirePlatformReader(ctx);
      return taxDeductionReport(args.month);
    },
    taxDeductionReportFile: async (_p: unknown, args: { month: string }, ctx: GraphQLContext) => {
      requirePlatformReader(ctx);
      return taxDeductionReportFile(args.month);
    },
  },
  Mutation: {
    updateTaxDeductionSettings: async (_p: unknown, args: { input: TaxDeductionSettingsInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_RW);
      assertPlatformFinanceWrite(ctx, ADMIN_RW);
      return updateTaxDeductionSettings(args.input, user.id);
    },
  },
};
