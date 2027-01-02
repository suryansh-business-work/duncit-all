import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { requireStoreAdmin } from '@modules/commerce/store/store.shared';
import { userDisplayOf } from '@modules/access/user/user.display';
import { requireHuman, type CaptchaCarrier } from '@modules/platform/captcha/captcha.guard';
import type { LegalEntityInput } from '@services/redress/legalEntity';
import type { OfficerInput } from '@services/redress/redress.intake';
import type { RedressStatus } from '@services/redress/redress.model';
import type { TableQueryInput } from '@utils/table-query';
import type { DarkPatternAuditInput } from './storeDarkPatternAudit';
import { storeGrievanceService, type StoreGrievanceInput } from './storeGrievance.service';
import { storeLegalInfoService } from './storeLegalInfo.service';

const nameOf = async (id: unknown) => (id ? (await userDisplayOf(String(id))).name : '');

/** The pet store's legal section. Staff fields need the store's own role, never Duncit's LEGAL_MANAGER. */
export const storeLegalResolvers = {
  StoreGrievance: { handled_by_name: (parent: { handled_by?: unknown }) => nameOf(parent.handled_by) },
  StoreGrievanceEvent: { by_name: (parent: { by?: unknown }) => nameOf(parent.by) },
  Query: {
    storeLegalInfo: () => storeLegalInfoService.get(),
    storeTrackGrievance: (_p: unknown, a: { grievance_no: string; email: string }) =>
      storeGrievanceService.track(a.grievance_no, a.email),
    storeMyGrievances: (_p: unknown, _a: unknown, ctx: GraphQLContext) => storeGrievanceService.mine(requireAuth(ctx).id),
    storeGrievancesTable: (_p: unknown, a: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return storeGrievanceService.table(a.query);
    },
    storeGrievance: (_p: unknown, a: { id: string }, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return storeGrievanceService.getById(a.id);
    },
    storeGrievanceStats: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireStoreAdmin(ctx);
      return storeGrievanceService.stats();
    },
  },
  Mutation: {
    storeSubmitGrievance: (_p: unknown, a: { input: StoreGrievanceInput & CaptchaCarrier }, ctx: GraphQLContext) => {
      requireHuman(ctx, a.input);
      return storeGrievanceService.submit(ctx.user?.id ?? null, a.input);
    },
    storeUpdateGrievance: (
      _p: unknown,
      a: { id: string; input: { status?: RedressStatus | null; resolution?: string | null } },
      ctx: GraphQLContext
    ) => storeGrievanceService.updateStatus(requireStoreAdmin(ctx).id, a.id, a.input),
    storeSaveLegalInfo: (_p: unknown, a: { input: LegalEntityInput }, ctx: GraphQLContext) =>
      storeLegalInfoService.save(a.input, requireStoreAdmin(ctx).id),
    storeSaveGrievanceOfficer: (_p: unknown, a: { input: OfficerInput }, ctx: GraphQLContext) =>
      storeLegalInfoService.saveOfficer(a.input, requireStoreAdmin(ctx).id),
    storeSaveDarkPatternAudit: (_p: unknown, a: { input: DarkPatternAuditInput }, ctx: GraphQLContext) =>
      storeLegalInfoService.saveDarkPatternAudit(a.input, requireStoreAdmin(ctx).id),
  },
};
