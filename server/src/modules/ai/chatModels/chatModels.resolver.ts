import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { INTEL_MANAGER } from '@modules/ai/intel/intel.constants';
import type { OpenAiModelKind } from '@modules/ai/openaiModels/openaiModels.types';
import { chatModelService } from './chatModels.service';

/** Everyone whose console has a chat with a model picker. Model names and efforts only; no key, no price. */
export const CHAT_MODEL_PICKERS = ['SUPER_ADMIN', 'TECH_MANAGER', 'AI_MANAGER', INTEL_MANAGER, 'CRM_MANAGER', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];

export const chatModelResolvers = {
  Query: {
    aiChatModelProviders: (_p: unknown, args: { kind?: OpenAiModelKind | null }, ctx: GraphQLContext) => {
      requireRole(ctx, CHAT_MODEL_PICKERS);
      return chatModelService.providers(args.kind ?? 'CHAT');
    },
  },
};
