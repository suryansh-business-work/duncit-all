import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { DarkPatternAuditInput } from '@services/redress/darkPatternAudit';
import type { LegalEntityInput } from '@services/redress/legalEntity';
import { legalInfoService } from './legalInfo.service';

export const legalInfoResolvers = {
  Query: {
    // Public on purpose: these are the details we are required to publish.
    legalInfo: () => legalInfoService.get(),
  },
  Mutation: {
    saveLegalInfo: (_p: unknown, args: { input: LegalEntityInput }, ctx: GraphQLContext) =>
      legalInfoService.save(args.input, requireRole(ctx, ['SUPER_ADMIN', 'LEGAL_MANAGER']).id),
    saveDarkPatternAudit: (_p: unknown, args: { input: DarkPatternAuditInput }, ctx: GraphQLContext) =>
      legalInfoService.saveDarkPatternAudit(args.input, requireRole(ctx, ['SUPER_ADMIN', 'LEGAL_MANAGER']).id),
  },
};
