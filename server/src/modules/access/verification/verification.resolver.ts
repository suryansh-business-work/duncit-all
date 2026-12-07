import { verificationService } from './verification.service';
import type { GraphQLContext } from '@context';
import { requireAuth, requireRole } from '@middleware/rbac';
import type { BankAccountInput } from '@modules/finance/finance/bankAccount';
import type { TableQueryInput } from '@utils/table-query';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { crmLeadVerifications } from '@modules/crm/leadUserMatch/leadVerifications';
import { getVerificationSettings, updateVerificationSettings, type VerificationSettingsInput } from './verification.settings';
import { verificationLogsTable } from './verificationLog.service';
import type { ContactField } from './verification.contact';

const ADMIN_ROLES = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER'];
/** Onboarding > Verification: who picks the vendor and the caps. */
const VERIFICATION_SETTINGS_ROLES = ['SUPER_ADMIN', 'ONBOARDING_MANAGER'];
/** Who reads the trail: the settings owners, and the admins who review verifications. */
const VERIFICATION_LOG_ROLES = [...new Set([...VERIFICATION_SETTINGS_ROLES, ...ADMIN_ROLES])];

type Types = { types?: string[] | null };

export const verificationResolvers = {
  Query: {
    myVerificationOptions: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.options(u.id);
    },
    verificationSettings: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, VERIFICATION_SETTINGS_ROLES);
      return getVerificationSettings();
    },
    verificationLogsTable: (_p: unknown, args: { user_id?: string | null; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, VERIFICATION_LOG_ROLES);
      return verificationLogsTable(args.query, args.user_id);
    },
    crmLeadVerifications: (_p: unknown, args: { entity_type: string; lead_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, [...CRM_RW]);
      return crmLeadVerifications(args.entity_type, args.lead_id);
    },
    myVerifications: (_p: unknown, args: Types, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.listForUser(u.id, args.types);
    },
    userVerifications: (_p: unknown, args: { user_id: string } & Types, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_ROLES);
      return verificationService.listForUser(args.user_id, args.types, { reveal: true });
    },
    userVerificationsTable: (
      _p: unknown,
      args: { user_id: string; query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_ROLES);
      return verificationService.tableForUser(args.user_id, args.query);
    },
  },
  Mutation: {
    submitVerification: (_p: unknown, args: { type: string; document_url: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.submit(u.id, args.type, args.document_url);
    },
    submitAddressVerification: (
      _p: unknown,
      args: {
        line1: string;
        line2?: string;
        city: string;
        state: string;
        pincode: string;
        country?: string;
      },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return verificationService.submitAddress(u.id, args);
    },
    submitAadhaarVerification: (
      _p: unknown,
      args: { aadhaar_number: string; document_url: string },
      ctx: GraphQLContext
    ) => {
      const u = requireAuth(ctx);
      return verificationService.submitAadhaar(u.id, args.aadhaar_number, args.document_url);
    },
    submitPanVerification: (_p: unknown, args: { pan_number: string; document_url?: string | null }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.submitPan(u.id, args.pan_number, args.document_url);
    },
    requestAadhaarOtp: (_p: unknown, args: { aadhaar_number: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.requestAadhaarOtp(u.id, args.aadhaar_number);
    },
    verifyAadhaarOtp: (_p: unknown, args: { otp: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.verifyAadhaarOtp(u.id, args.otp);
    },
    updateVerificationSettings: (_p: unknown, args: { input: VerificationSettingsInput }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, VERIFICATION_SETTINGS_ROLES);
      return updateVerificationSettings(actor.id, args.input);
    },
    submitBankVerification: (_p: unknown, args: { input: BankAccountInput }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.submitBank(u.id, args.input);
    },
    requestMyNumberVerificationOtp: (_p: unknown, args: { field: ContactField }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.requestNumberOtp(u.id, args.field);
    },
    confirmMyNumberVerificationOtp: (_p: unknown, args: { field: ContactField; otp: string }, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.confirmNumberOtp(u.id, args.field, args.otp);
    },
    refreshBankVerification: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const u = requireAuth(ctx);
      return verificationService.refreshBank(u.id);
    },
    reviewVerification: (
      _p: unknown,
      args: { user_id: string; type: string; status: string; reject_reason?: string },
      ctx: GraphQLContext
    ) => {
      const admin = requireRole(ctx, ADMIN_ROLES);
      return verificationService.review(admin.id, args.user_id, args.type, args.status, args.reject_reason);
    },
  },
};
