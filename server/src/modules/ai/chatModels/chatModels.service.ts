import { GraphQLError } from 'graphql';
import { isClaudeModel } from '@services/anthropic/anthropic.client';
import { openAiModelService } from '@modules/ai/openaiModels/openaiModels.service';
import type { OpenAiModelKind } from '@modules/ai/openaiModels/openaiModels.types';
import { claudeCatalogue, type ChatModelOption } from './chatModels.anthropic';

/**
 * What a chat's model picker offers, provider first: Anthropic's live list
 * and the OpenAI models switched on in Tech › OpenAI › Models, each with the
 * efforts it accepts. The same list is what a pick is checked against, so a
 * model or effort the picker would not offer is refused on the server too.
 */

export const CHAT_PROVIDERS = ['ANTHROPIC', 'OPENAI'] as const;
export type ChatProvider = (typeof CHAT_PROVIDERS)[number];

export interface ChatProviderOptions {
  provider: ChatProvider;
  label: string;
  /** False when the provider's key is not set in the Tech portal. */
  configured: boolean;
  default_model: string;
  models: ChatModelOption[];
  error: string;
}

export interface ChatModelPick {
  model?: string | null;
  effort?: string | null;
}

async function openAi(kind: OpenAiModelKind): Promise<ChatProviderOptions> {
  const { default_model, options } = await openAiModelService.options(kind);
  return {
    provider: 'OPENAI',
    label: 'OpenAI',
    configured: true,
    default_model,
    models: options.map((option) => ({ id: option.id, label: option.id, efforts: option.efforts, default_effort: option.default_effort })),
    error: '',
  };
}

async function anthropic(): Promise<ChatProviderOptions> {
  const catalogue = await claudeCatalogue();
  return { provider: 'ANTHROPIC', label: 'Anthropic', ...catalogue };
}

const refuse = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export const chatModelService = {
  providers(kind: OpenAiModelKind = 'CHAT'): Promise<ChatProviderOptions[]> {
    return Promise.all([anthropic(), openAi(kind)]);
  },

  /**
   * The pick as it may be sent: empty fields stay empty (the feature's own
   * model, the model's own effort); a model or effort no picker offers is refused.
   */
  async checked(pick: ChatModelPick, kind: OpenAiModelKind = 'CHAT'): Promise<{ model: string; effort: string }> {
    const model = pick.model?.trim() ?? '';
    const effort = pick.effort?.trim() ?? '';
    if (!model) {
      if (effort) throw refuse('Pick a model before an effort.');
      return { model: '', effort: '' };
    }
    const provider = isClaudeModel(model) ? await anthropic() : await openAi(kind);
    const option = provider.models.find((item) => item.id === model);
    if (!option) throw refuse(`${model} is not a model ${provider.label} offers here.`);
    if (effort && !option.efforts.includes(effort)) throw refuse(`${model} does not take the effort "${effort}".`);
    return { model, effort };
  },
};
