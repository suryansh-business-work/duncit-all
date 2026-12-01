import { problemOfResponse, textOfResponse, toInput, toTools, usageOfResponse, type ResponsesPayload, type WireMessage, type WireTool } from './openai.responses';

/**
 * How one call is put on OpenAI's wire for the model it runs on.
 *
 * A model that does not reason takes chat/completions exactly as before. A
 * reasoning model refuses a temperature and a plain token limit, takes an
 * effort, and — on OpenAI's own host — is called through the Responses API. A
 * compatible proxy or Gemini's endpoint stays on chat/completions, which is the
 * only wire they are sure to have.
 */

const OPENAI_HOST = 'https://api.openai.com/';

/**
 * Room for reasoning, by effort: it is billed and counted as output, so a limit
 * sized for the answer alone would be spent before a word of it is written.
 * A ceiling, not a spend — only the tokens actually used are billed.
 */
const REASONING_ROOM: Readonly<Record<string, number>> = { none: 0, minimal: 1_000, low: 4_000, medium: 12_000, high: 25_000, xhigh: 40_000, max: 64_000 };
const DEFAULT_ROOM = 12_000;

export interface WireModel {
  model: string;
  effort: string;
  reasoning: boolean;
  maxOutputTokens: number | null;
}

export interface WireRequest {
  messages: readonly WireMessage[];
  temperature?: number;
  max_tokens?: number;
  json?: boolean;
  tools?: readonly WireTool[];
  stream?: boolean;
}

export interface WireCall {
  path: '/chat/completions' | '/responses';
  body: Record<string, unknown>;
}

/** The token limit for a reasoning model: the answer's own, plus room to think. */
export function reasoningLimit(maxTokens: number | undefined, model: WireModel): number | undefined {
  if (maxTokens === undefined) return undefined;
  const limit = maxTokens + (REASONING_ROOM[model.effort] ?? DEFAULT_ROOM);
  return model.maxOutputTokens ? Math.min(limit, model.maxOutputTokens) : limit;
}

function responsesBody(req: WireRequest, model: WireModel): Record<string, unknown> {
  const body: Record<string, unknown> = { model: model.model, input: toInput(req.messages), store: false };
  const limit = reasoningLimit(req.max_tokens, model);
  if (limit !== undefined) body.max_output_tokens = limit;
  if (model.effort) body.reasoning = { effort: model.effort };
  if (req.json) body.text = { format: { type: 'json_object' } };
  if (req.tools?.length) {
    body.tools = toTools(req.tools);
    body.tool_choice = 'auto';
  }
  if (req.stream) body.stream = true;
  return body;
}

function chatBody(req: WireRequest, model: WireModel): Record<string, unknown> {
  const body: Record<string, unknown> = { model: model.model, messages: req.messages };
  if (req.stream) {
    body.stream = true;
    body.stream_options = { include_usage: true };
  }
  if (req.tools?.length) {
    body.tools = req.tools;
    body.tool_choice = 'auto';
  }
  if (model.reasoning) {
    const limit = reasoningLimit(req.max_tokens, model);
    if (limit !== undefined) body.max_completion_tokens = limit;
    if (model.effort) body.reasoning_effort = model.effort;
  } else {
    if (req.temperature !== undefined) body.temperature = req.temperature;
    if (req.max_tokens !== undefined) body.max_tokens = req.max_tokens;
  }
  if (req.json) body.response_format = { type: 'json_object' };
  return body;
}

/** The request for this model on this host. */
export function buildCall(base: string, req: WireRequest, model: WireModel): WireCall {
  if (model.reasoning && base.startsWith(OPENAI_HOST)) return { path: '/responses', body: responsesBody(req, model) };
  return { path: '/chat/completions', body: chatBody(req, model) };
}

/**
 * The same call without the one setting OpenAI just refused, or null when the
 * refusal was about something else. A model the catalogue does not know yet may
 * take other settings than its name suggests, and losing a temperature or an
 * effort is better than losing the feature.
 */
export function withoutRefused(call: WireCall, message: string): WireCall | null {
  const body = { ...call.body };
  const text = message.toLowerCase();
  if (text.includes('max_completion_tokens') && body.max_tokens !== undefined) {
    body.max_completion_tokens = body.max_tokens;
    delete body.max_tokens;
  } else if (text.includes('temperature') && body.temperature !== undefined) {
    delete body.temperature;
  } else if (text.includes('effort') && (body.reasoning !== undefined || body.reasoning_effort !== undefined)) {
    delete body.reasoning;
    delete body.reasoning_effort;
  } else {
    return null;
  }
  return { ...call, body };
}

const MAX_RETRIES = 2;

export interface OpenAiUsagePayload {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

interface ChatPayload {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: OpenAiUsagePayload;
}

export interface WireAnswer {
  content: string;
  usage?: OpenAiUsagePayload;
  /** Why there is no content, when the provider says so. */
  problem: string;
}

/** The text, usage and reason in a successful response, whichever wire it came on. */
export async function readAnswer(res: Response, path: WireCall['path']): Promise<WireAnswer> {
  const json: unknown = await res.json().catch(() => ({}));
  if (path === '/responses') {
    const payload = json as ResponsesPayload;
    return { content: textOfResponse(payload), usage: usageOfResponse(payload.usage) ?? undefined, problem: problemOfResponse(payload) };
  }
  const payload = json as ChatPayload;
  return { content: String(payload.choices?.[0]?.message?.content ?? ''), usage: payload.usage, problem: '' };
}

interface ErrorPayload {
  error?: { message?: string };
}

/** The reason in an error response, as readable as the provider made it. */
export async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  try {
    const parsed = JSON.parse(text) as ErrorPayload;
    return parsed.error?.message ?? text.slice(0, 500);
  } catch {
    return text.slice(0, 500);
  }
}

/**
 * POST the call. A 400 about one setting is sent again without it; any other
 * refusal comes back with its reason. Throws only when nothing answered.
 */
export async function postCall(base: string, apiKey: string, first: WireCall, signal?: AbortSignal): Promise<{ res: Response; error: string }> {
  let call: WireCall | null = first;
  for (let attempt = 0; ; attempt += 1) {
    const res: Response = await fetch(`${base}${call.path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(call.body),
      signal,
    });
    if (res.ok) return { res, error: '' };
    const error = await readError(res);
    call = res.status === 400 && attempt < MAX_RETRIES ? withoutRefused(call, error) : null;
    if (!call) return { res, error };
  }
}
