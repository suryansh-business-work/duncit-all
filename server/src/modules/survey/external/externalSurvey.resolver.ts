import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { requireHuman, type CaptchaCarrier } from '@modules/platform/captcha/captcha.guard';
import { CRM_RW } from '@modules/crm/crm/crm.constants';
import { EXTERNAL_SURVEY_ROLES, EXTERNAL_SURVEY_USER_READ, type ExternalSurveyStatus } from './externalSurvey.constants';
import { surveyInsights } from './externalSurvey.insights';
import { crmLeadExternalSurveys, userExternalSurveyResponses } from './externalSurvey.match';
import { externalSurveyRespond } from './externalSurvey.respond';
import { externalSurveyService } from './externalSurvey.service';
import { surveyDashboard } from './surveyDashboard';
import { surveyLogService } from './surveyLog.service';
import type { SurveyLogChannel } from './surveyLog.model';

type TableArgs = { query?: TableQueryInput | null };
type IdArgs = { id: string };
type InputArgs<T = unknown> = { input: T };

const staff = (ctx: GraphQLContext) => requireRole(ctx, EXTERNAL_SURVEY_ROLES);

/**
 * Staff fields are SUPER_ADMIN + ONBOARDING_MANAGER on every call; the CRM tab
 * is CRM staff; the Admin user page admits the same readers as the internal
 * survey answers. The visitor fields are public by design (see the schema).
 */
export const externalSurveyResolvers = {
  Query: {
    externalSurveysTable: (_p: unknown, args: TableArgs, ctx: GraphQLContext) => {
      staff(ctx);
      return externalSurveyService.table(args.query);
    },
    externalSurvey: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      staff(ctx);
      return externalSurveyService.getById(args.id);
    },
    externalSurveyResponsesTable: (_p: unknown, args: TableArgs & { survey_id: string }, ctx: GraphQLContext) => {
      staff(ctx);
      return externalSurveyService.responsesTable(args.survey_id, args.query);
    },
    externalSurveyResponse: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      staff(ctx);
      return externalSurveyService.response(args.id);
    },
    externalSurveyInsights: (_p: unknown, args: IdArgs & { days?: number | null }, ctx: GraphQLContext) => {
      staff(ctx);
      return surveyInsights(args.id, args.days ?? 30);
    },
    surveyDashboard: (_p: unknown, args: { days?: number | null }, ctx: GraphQLContext) => {
      staff(ctx);
      return surveyDashboard(args.days ?? 30);
    },
    surveyLogsTable: (_p: unknown, args: TableArgs & { channel: SurveyLogChannel }, ctx: GraphQLContext) => {
      staff(ctx);
      return surveyLogService.table(args.channel, args.query);
    },
    crmLeadExternalSurveys: (_p: unknown, args: { entity_type: string; lead_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, [...CRM_RW]);
      return crmLeadExternalSurveys(args.entity_type, args.lead_id);
    },
    userExternalSurveyResponses: (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, EXTERNAL_SURVEY_USER_READ);
      return userExternalSurveyResponses(args.user_id);
    },
    publicExternalSurvey: (_p: unknown, args: { code: string }) => externalSurveyRespond.get(args.code),
  },
  Mutation: {
    createExternalSurvey: (_p: unknown, args: InputArgs, ctx: GraphQLContext) => {
      const user = staff(ctx);
      return externalSurveyService.create(args.input, user.id);
    },
    updateExternalSurvey: (_p: unknown, args: IdArgs & InputArgs, ctx: GraphQLContext) => {
      const user = staff(ctx);
      return externalSurveyService.update(args.id, args.input, user.id);
    },
    duplicateExternalSurvey: (_p: unknown, args: IdArgs & { title?: string | null }, ctx: GraphQLContext) => {
      const user = staff(ctx);
      return externalSurveyService.duplicate(args.id, user.id, args.title);
    },
    setExternalSurveyStatus: (_p: unknown, args: IdArgs & { status: ExternalSurveyStatus }, ctx: GraphQLContext) => {
      const user = staff(ctx);
      return externalSurveyService.setStatus(args.id, args.status, user.id);
    },
    deleteExternalSurvey: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      const user = staff(ctx);
      return externalSurveyService.remove(args.id, user.id);
    },
    deleteExternalSurveyResponse: (_p: unknown, args: IdArgs, ctx: GraphQLContext) => {
      const user = staff(ctx);
      return externalSurveyService.removeResponse(args.id, user.id);
    },
    recordExternalSurveyView: (_p: unknown, args: { code: string }) => externalSurveyRespond.view(args.code),
    startExternalSurvey: (_p: unknown, args: InputArgs) => externalSurveyRespond.start(args.input),
    saveExternalSurveyProgress: (_p: unknown, args: InputArgs) => externalSurveyRespond.save(args.input),
    submitExternalSurvey: (_p: unknown, args: InputArgs<CaptchaCarrier>, ctx: GraphQLContext) =>
      externalSurveyRespond.submit(args.input, () => requireHuman(ctx, args.input)),
    resendExternalSurveyCode: (_p: unknown, args: InputArgs) => externalSurveyRespond.resendCode(args.input),
    verifyExternalSurveyEmail: (_p: unknown, args: InputArgs) => externalSurveyRespond.verify(args.input),
  },
};
