import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { ONBOARDING_QUESTION_ROLES } from './onboardingQuestion.model';
import { onboardingQuestionService } from './onboardingQuestion.service';

export const onboardingQuestionResolvers = {
  Query: {
    onboardingQuestionsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_QUESTION_ROLES);
      return onboardingQuestionService.table(args.query);
    },
    onboardingQuestion: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_QUESTION_ROLES);
      return onboardingQuestionService.getById(args.id);
    },
  },
  Mutation: {
    createOnboardingQuestion: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_QUESTION_ROLES);
      return onboardingQuestionService.create(args.input);
    },
    updateOnboardingQuestion: (_p: unknown, args: { id: string; input: unknown }, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_QUESTION_ROLES);
      return onboardingQuestionService.update(args.id, args.input);
    },
    deleteOnboardingQuestion: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, ONBOARDING_QUESTION_ROLES);
      return onboardingQuestionService.remove(args.id);
    },
  },
};
