import type { OpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { openaiChat } from '@services/openai/openai.client';
import { WorkflowStepError } from '../workflow.constants';
import type { RunContext } from './context';

/** One AI answer for a run: attributed to the person, refused and limited like every other AI feature. */

export interface AiAnswer {
  content: string;
  model: string;
  tokens: number;
}

export interface AiAsk {
  task: OpenAiTaskKey;
  system: string;
  user: string;
  json?: boolean;
  model?: string;
  maxTokens?: number;
}

const RETRYABLE = new Set(['NETWORK', 'UPSTREAM', 'EMPTY']);

/** An AI call that did not answer, as a failed step. */
export const aiFailure = (code: string, message: string): WorkflowStepError => new WorkflowStepError(`AI_${code}`, message, RETRYABLE.has(code));

export async function askAi(ctx: Pick<RunContext, 'user' | 'settings' | 'workflow'>, ask: AiAsk): Promise<AiAnswer> {
  const res = await openaiChat({
    task: ask.task,
    messages: [
      { role: 'system', content: ask.system },
      { role: 'user', content: ask.user },
    ],
    json: ask.json,
    model: ask.model || ctx.settings.default_model || undefined,
    max_tokens: ask.maxTokens ?? 2500,
    detail: `workflow ${String(ctx.workflow._id)}`,
    user_id: ctx.user.id,
  });
  if (!res.ok) throw aiFailure(res.code, res.message);
  return { content: res.content, model: res.model, tokens: res.usage?.total_tokens ?? 0 };
}

/** The JSON an answer holds. A model sometimes fences it. */
export function parseJson(content: string): unknown {
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/.exec(content);
  try {
    return JSON.parse(fenced ? fenced[1] : content);
  } catch {
    throw new WorkflowStepError('AI_NOT_JSON', 'The AI did not answer with data in the shape asked for.', true);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}
