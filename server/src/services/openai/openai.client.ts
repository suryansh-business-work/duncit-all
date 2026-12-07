import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { describeFetchFailure } from '@utils/outboundFetch';
import { resolveOpenAiModel, type ResolvedModel } from '@modules/ai/openaiModels/openaiModels.resolve';
import { SEED_DEFAULTS, type OpenAiModelKind } from '@modules/ai/openaiModels/openaiModels.types';
import { OPENAI_TASKS, openAiTaskKind, type OpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { isAiFeatureEnabled } from '@modules/ai/aiFeature/aiFeature.guard';
import { aiLimitRefusal } from '@modules/ai/aiLimits/aiLimits.guard';
import { claudeMessages, isClaudeModel } from '@services/anthropic/anthropic.client';
import { buildCall, postCall, readAnswer, type OpenAiUsagePayload } from './openai.wire';

export { readError } from './openai.wire';

/**
 * The ONE place the product talks to OpenAI.
 *
 * Every feature that used to `fetch` chat/completions itself now goes through
 * here, because usage and cost can only be attributed at the moment of the
 * call: the token counts come back on the response and nothing downstream can
 * reconstruct them. A call written around this funnel spends real money and
 * appears nowhere in the AI portal, which is the failure this exists to stop.
 *
 * Credentials come from the Tech-portal OPENAI env entry. The model is the one
 * the call pins, else the default chosen for its kind in Tech › Environment ›
 * OpenAI › Models (see ai/openaiModels), called with the effort set there. A
 * model named `gemini-…` (set per prompt in the AI Library), which goes to
 * Google's OpenAI-compatible endpoint with the GEMINI entry's key, so a feature
 * can run on Gemini's free tier and still be counted here, and a model named
 * `claude-…`, which goes to Anthropic with the ANTHROPIC entry's key through
 * the Claude transport (services/anthropic) — same switch, same usage row,
 * same failure codes; only the temperature is dropped, which Claude's current
 * models refuse. The result
 * is a discriminated union rather than a thrown error, because the call sites
 * disagree on what a failure means — moderation fails open, the admin tools
 * raise a GraphQL error, the changelog falls back to a mechanical one — and
 * that decision stays with them.
 */

export type OpenAiRole = 'system' | 'user' | 'assistant';

/** `content` is `unknown` because vision calls send an array of content parts. */
export interface OpenAiMessage {
  role: OpenAiRole;
  content: unknown;
}

export interface OpenAiChatRequest {
  /** Catalogue key — what the spend is attributed to. */
  task: OpenAiTaskKey;
  messages: OpenAiMessage[];
  temperature?: number;
  max_tokens?: number;
  /** Ask for `response_format: json_object`. */
  json?: boolean;
  /** Pin a model instead of the default of the task's kind. */
  model?: string;
  /** The reasoning effort of this one call; the model's own setting when omitted. */
  effort?: string;
  /** Context for this one call — entity, template key, lead id … */
  detail?: string;
  user_id?: string;
  /** A specific Tech portal OpenAI entry (Duncit Intel's setting); unset = the active default. */
  credentials?: { apiKey: string; base: string } | null;
}

/**
 * `DISABLED` — the feature (task) is switched off in AI portal > AI Features.
 * `LIMIT_REACHED` — the person's, the channel's or the app's AI allowance is used up (AI portal > Usage & Limits).
 */
export type OpenAiFailureCode = 'NOT_CONFIGURED' | 'DISABLED' | 'LIMIT_REACHED' | 'NETWORK' | 'UPSTREAM' | 'EMPTY';

/** Refused here, before anything was sent: a skipped call, not a failed one. */
export const isRefusal = (code: string): boolean => code === 'DISABLED' || code === 'NOT_CONFIGURED' || code === 'LIMIT_REACHED';

/** What the call burned, in OpenAI's names whichever provider answered; zeros when the provider sent none. */
export interface OpenAiUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export type OpenAiChatResult =
  | { ok: true; content: string; model: string; usage: OpenAiUsage }
  | { ok: false; code: OpenAiFailureCode; status: number; message: string; model: string };

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const PREVIEW_LIMIT = 2000;

/** The provider's usage, whole, so a caller recording cost never reads an absent field. */
const usageOf = (payload?: OpenAiUsagePayload): OpenAiUsage => ({
  prompt_tokens: payload?.prompt_tokens ?? 0,
  completion_tokens: payload?.completion_tokens ?? 0,
  total_tokens: payload?.total_tokens ?? 0,
});

/* -------------------------------- previews ------------------------------ */

/** Flatten one message's content — a vision part list becomes its text plus an image count. */
function contentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return JSON.stringify(content ?? '');
  const texts: string[] = [];
  let images = 0;
  for (const part of content as Array<Record<string, unknown>>) {
    if (part?.type === 'image_url') images += 1;
    else if (typeof part?.text === 'string') texts.push(part.text);
  }
  if (images > 0) texts.push(`[${images} image(s)]`);
  return texts.join('\n');
}

/**
 * The prompt as sent, minus the system prompt. The system half is the same for
 * every call of a task and is already readable in the Prompt Library; what
 * makes a row worth opening is the half that differed.
 */
function requestPreview(messages: OpenAiMessage[]): string {
  return messages
    .filter((m) => m.role !== 'system')
    .map((m) => `${m.role}: ${contentText(m.content)}`)
    .join('\n\n')
    .slice(0, PREVIEW_LIMIT);
}

/* --------------------------------- config ------------------------------- */

const isGeminiModel = (model: string): boolean => model.toLowerCase().startsWith('gemini-');

/**
 * The Tech portal env category holding the key a model is sent with, so a
 * "not configured" answer can link to the one field that fixes it.
 */
export function envCategoryOfModel(model: string): 'GEMINI' | 'ANTHROPIC' | 'OPENAI' {
  if (isGeminiModel(model)) return 'GEMINI';
  return isClaudeModel(model) ? 'ANTHROPIC' : 'OPENAI';
}

/**
 * What an unpinned call runs on while no default is chosen: the Tech portal
 * entry's model for anything that answers in text, the shipped model for audio.
 */
function fallbackModel(kind: OpenAiModelKind, envModel: string): string {
  if (kind === 'TRANSCRIPTION' || kind === 'SPEECH' || kind === 'EMBEDDING') return SEED_DEFAULTS[kind];
  return envModel.trim() || SEED_DEFAULTS.CHAT;
}

/** A model of another provider: no OpenAI effort and no reasoning wire of its own here. */
const plainModel = (model: string): ResolvedModel => ({ model, effort: '', reasoning: false, maxOutputTokens: null });

export async function resolveConfig(pinnedModel?: string, kind: OpenAiModelKind = 'CHAT', effort?: string) {
  const pinned = pinnedModel?.trim() ?? '';
  if (isGeminiModel(pinned)) {
    const apiKey = await getRuntimeEnvValue('GEMINI_API_KEY');
    return { provider: 'Gemini', apiKey: apiKey.trim(), base: GEMINI_BASE, ...plainModel(pinned) };
  }
  if (isClaudeModel(pinned)) {
    const apiKey = await getRuntimeEnvValue('ANTHROPIC_API_KEY');
    return { provider: 'Anthropic', apiKey: apiKey.trim(), base: '', ...plainModel(pinned) };
  }
  const [apiKey, baseUrl, envModel] = await Promise.all([
    getRuntimeEnvValue('OPENAI_API_KEY'),
    getRuntimeEnvValue('OPENAI_BASE_URL'),
    getRuntimeEnvValue('OPENAI_MODEL'),
  ]);
  return {
    provider: 'OpenAI',
    apiKey: apiKey.trim(),
    base: (baseUrl.trim() || 'https://api.openai.com/v1').replace(/\/$/, ''),
    ...(await resolveOpenAiModel({ pinned, kind, fallback: fallbackModel(kind, envModel), effort })),
  };
}

/* -------------------------------- recording ----------------------------- */

export interface RecordInput {
  req: OpenAiChatRequest;
  model: string;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  httpStatus: number;
  usage?: OpenAiUsagePayload;
  response?: string;
  error?: string;
  startedAt: number;
}

/**
 * Fire-and-forget on purpose: a feature must not fail because its accounting
 * row could not be written, and the row is worth having even when the call it
 * describes failed.
 */
export function record(input: RecordInput): void {
  const meta = OPENAI_TASKS[input.req.task];
  openAiUsageService
    .recordUsage({
      task: input.req.task,
      task_label: meta.label,
      module: meta.module,
      detail: input.req.detail ?? '',
      model: input.model,
      status: input.status,
      http_status: input.httpStatus,
      prompt_tokens: input.usage?.prompt_tokens ?? 0,
      completion_tokens: input.usage?.completion_tokens ?? 0,
      total_tokens: input.usage?.total_tokens ?? 0,
      duration_ms: Date.now() - input.startedAt,
      request_preview: requestPreview(input.req.messages),
      response_preview: (input.response ?? '').slice(0, PREVIEW_LIMIT),
      error_message: input.error ?? '',
      user_id: input.req.user_id,
    })
    .catch(() => undefined);
}

/* ---------------------------------- call -------------------------------- */

/** The same funnel on Claude's wire: the transport answers, the usage row is written here. */
async function claudeChat(req: OpenAiChatRequest, apiKey: string, model: string, startedAt: number): Promise<OpenAiChatResult> {
  const out = await claudeMessages({ apiKey, model, messages: req.messages, max_tokens: req.max_tokens, json: req.json, effort: req.effort });
  if (!out.ok) {
    record({ req, model, status: 'FAILED', httpStatus: out.status, usage: out.usage, error: out.message, startedAt });
    return { ok: false, code: out.code, status: out.status, message: out.message, model };
  }
  record({ req, model, status: 'SUCCESS', httpStatus: out.status, usage: out.usage, response: out.content, startedAt });
  return { ok: true, content: out.content, model, usage: usageOf(out.usage) };
}

/** POST the chat completion, or describe why it never happened. */
export async function openaiChat(req: OpenAiChatRequest): Promise<OpenAiChatResult> {
  const startedAt = Date.now();
  const config = await resolveConfig(req.model, openAiTaskKind(req.task), req.effort);
  const { provider, model } = config;
  const apiKey = (provider === 'OpenAI' && req.credentials?.apiKey) || config.apiKey;
  const base = (provider === 'OpenAI' && req.credentials?.base) || config.base;

  // The AI Features switch. Off takes the same refused-call path as a missing
  // key, so every call site falls back exactly as it already does for that.
  if (!(await isAiFeatureEnabled(req.task))) {
    const message = 'This AI feature is switched off in the AI portal (AI Features).';
    record({ req, model, status: 'SKIPPED', httpStatus: 0, error: message, startedAt });
    return { ok: false, code: 'DISABLED', status: 0, message, model };
  }

  const limit = await aiLimitRefusal(req);
  if (limit) {
    record({ req, model, status: 'SKIPPED', httpStatus: 0, error: limit.message, startedAt });
    return { ok: false, code: 'LIMIT_REACHED', status: 0, message: limit.message, model };
  }

  if (!apiKey) {
    const message = `${provider} is not configured. Set the ${provider.toUpperCase()} API key in the Tech portal.`;
    record({ req, model, status: 'SKIPPED', httpStatus: 0, error: message, startedAt });
    return { ok: false, code: 'NOT_CONFIGURED', status: 0, message, model };
  }

  if (provider === 'Anthropic') return claudeChat(req, apiKey, model, startedAt);

  const call = buildCall(base, req, config);
  let sent: Awaited<ReturnType<typeof postCall>>;
  try {
    sent = await postCall(base, apiKey, call);
  } catch (err) {
    const detail = describeFetchFailure(err);
    const fallback = err instanceof Error ? err.message : `${provider} request failed`;
    const message = detail ? `${provider} is unreachable (${detail})` : fallback;
    record({ req, model, status: 'FAILED', httpStatus: 0, error: message, startedAt });
    return { ok: false, code: 'NETWORK', status: 0, message, model };
  }

  const { res } = sent;
  if (!res.ok) {
    record({ req, model, status: 'FAILED', httpStatus: res.status, error: sent.error, startedAt });
    return { ok: false, code: 'UPSTREAM', status: res.status, message: sent.error, model };
  }

  const { content, usage, problem } = await readAnswer(res, call.path);
  const emptyReason = problem || 'OpenAI returned an empty response';
  // A refusal still burned tokens, so the usage is recorded either way.
  const status = content ? 'SUCCESS' : 'FAILED';
  record({ req, model, status, httpStatus: res.status, usage, response: content, error: content ? '' : emptyReason, startedAt });

  if (!content) return { ok: false, code: 'EMPTY', status: res.status, message: emptyReason, model };
  return { ok: true, content, model, usage: usageOf(usage) };
}
