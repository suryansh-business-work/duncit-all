import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { INTEL_MANAGER } from '@modules/ai/intel/intel.constants';
import type { TableQueryInput } from '@utils/table-query';
import { openAiModelService, type OpenAiModelLimitsInput } from './openaiModels.service';
import type { OpenAiModelKind } from './openaiModels.types';

// The people who own the OpenAI key decide which models it may be spent on.
const MODELS_MANAGE = ['SUPER_ADMIN', 'TECH_MANAGER'];
// Everyone whose console has a model picker (CRM: the AI Call dialog). Prices only; no key, no secret.
const MODELS_PICK = [...MODELS_MANAGE, 'AI_MANAGER', INTEL_MANAGER, 'CRM_MANAGER'];

export const openAiModelResolvers = {
  Query: {
    openAiModelCatalog: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.catalog();
    },
    openAiModelsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.table(args.query);
    },
    openAiModelOptions: (_p: unknown, args: { kind: OpenAiModelKind }, ctx: GraphQLContext) => {
      requireRole(ctx, MODELS_PICK);
      return openAiModelService.options(args.kind);
    },
  },
  Mutation: {
    syncOpenAiModels: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.sync();
    },
    setOpenAiModelEnabled: (_p: unknown, args: { model: string; enabled: boolean }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.setEnabled(args.model, args.enabled, user.id);
    },
    setOpenAiModelEffort: (_p: unknown, args: { model: string; effort: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.setEffort(args.model, args.effort, user.id);
    },
    setOpenAiDefaultModel: (_p: unknown, args: { kind: OpenAiModelKind; model: string }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.setDefault(args.kind, args.model, user.id);
    },
    updateOpenAiModelLimits: (_p: unknown, args: { input: OpenAiModelLimitsInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, MODELS_MANAGE);
      return openAiModelService.updateLimits(args.input, user.id);
    },
  },
};
