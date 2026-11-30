import type { StreamAccumulator, StreamUsage } from './openai.sse';

/**
 * OpenAI's Responses API, in the funnel's own words: chat-style messages and
 * tools in, the same text, tool calls and usage out. Reasoning models are
 * called through it, because it is the only wire on which they take both an
 * effort and tools. Pure, so it is unit-tested without a network.
 */

export interface WireMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: unknown;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
}

export interface WireTool {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

type Item = Record<string, unknown>;

/** One chat content part as the Responses API takes it. */
function part(raw: Item, role: WireMessage['role']): Item {
  if (raw.type === 'image_url') {
    const image = (raw.image_url ?? {}) as { url?: string; detail?: string };
    return { type: 'input_image', image_url: image.url ?? '', detail: image.detail ?? 'auto' };
  }
  if (raw.type === 'file') {
    const file = (raw.file ?? {}) as { filename?: string; file_data?: string; file_id?: string };
    return { type: 'input_file', ...file };
  }
  return { type: role === 'assistant' ? 'output_text' : 'input_text', text: typeof raw.text === 'string' ? raw.text : '' };
}

const textOf = (content: unknown): string => (typeof content === 'string' ? content : JSON.stringify(content ?? ''));

function contentOf(message: WireMessage): unknown {
  if (Array.isArray(message.content)) return (message.content as Item[]).map((raw) => part(raw, message.role));
  return textOf(message.content);
}

/** Chat turns, tool calls and tool results as Responses input items, in order. */
export function toInput(messages: readonly WireMessage[]): Item[] {
  const items: Item[] = [];
  for (const message of messages) {
    if (message.role === 'tool') {
      items.push({ type: 'function_call_output', call_id: message.tool_call_id ?? '', output: textOf(message.content) });
      continue;
    }
    const hasContent = message.content !== null && message.content !== undefined && message.content !== '';
    if (hasContent || !message.tool_calls?.length) items.push({ role: message.role, content: contentOf(message) });
    for (const call of message.tool_calls ?? []) {
      items.push({ type: 'function_call', call_id: call.id, name: call.function.name, arguments: call.function.arguments });
    }
  }
  return items;
}

/** `strict` is sent off because the product's tool schemas are plain JSON Schema, which strict mode refuses. */
export const toTools = (tools: readonly WireTool[]): Item[] =>
  tools.map(({ function: fn }) => ({ type: 'function', name: fn.name, description: fn.description, parameters: fn.parameters, strict: false }));

interface ResponsesUsage {
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
}

interface OutputItem {
  type?: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  content?: Array<{ type?: string; text?: string; refusal?: string }>;
}

export interface ResponsesPayload {
  status?: string;
  error?: { message?: string } | null;
  incomplete_details?: { reason?: string } | null;
  output?: OutputItem[];
  usage?: ResponsesUsage | null;
}

/** Usage under the names the usage log keeps. */
export function usageOfResponse(usage: ResponsesUsage | null | undefined): StreamUsage | null {
  if (!usage) return null;
  const prompt = usage.input_tokens ?? 0;
  const completion = usage.output_tokens ?? 0;
  return { prompt_tokens: prompt, completion_tokens: completion, total_tokens: usage.total_tokens ?? prompt + completion };
}

/** The answer's text, joined from every message the model wrote. */
export function textOfResponse(payload: ResponsesPayload): string {
  return (payload.output ?? [])
    .filter((item) => item.type === 'message')
    .flatMap((item) => item.content ?? [])
    .map((piece) => piece.text ?? '')
    .join('');
}

/** Why an answer is empty or cut short, when the response says so; '' otherwise. */
export function problemOfResponse(payload: ResponsesPayload): string {
  if (payload.error?.message) return payload.error.message;
  if (payload.status === 'incomplete' && payload.incomplete_details?.reason === 'max_output_tokens') {
    return 'The model used its whole token limit before it answered. Lower its effort or raise the limit.';
  }
  const refusal = (payload.output ?? []).flatMap((item) => item.content ?? []).find((piece) => piece.refusal);
  return refusal?.refusal ?? '';
}

interface ResponsesEvent {
  type?: string;
  delta?: string;
  item?: OutputItem;
  message?: string;
  response?: ResponsesPayload;
}

function finish(acc: StreamAccumulator, response: ResponsesPayload | undefined): void {
  acc.usage = usageOfResponse(response?.usage) ?? acc.usage;
  acc.finishReason = response?.status ?? 'completed';
  const problem = response ? problemOfResponse(response) : '';
  if (problem && !acc.content && acc.toolCalls.length === 0) acc.error = problem;
}

/** Feed one streamed event; returns the text it added (for live streaming). */
export function applyResponsesEvent(acc: StreamAccumulator, payload: string): string {
  let event: ResponsesEvent;
  try {
    event = JSON.parse(payload) as ResponsesEvent;
  } catch {
    return '';
  }
  switch (event.type) {
    case 'response.output_text.delta':
      acc.content += event.delta ?? '';
      return event.delta ?? '';
    case 'response.output_item.done':
      if (event.item?.type === 'function_call') {
        acc.toolCalls.push({ id: event.item.call_id ?? '', name: event.item.name ?? '', arguments: event.item.arguments ?? '' });
      }
      return '';
    case 'response.completed':
    case 'response.incomplete':
      finish(acc, event.response);
      return '';
    case 'response.failed':
      acc.usage = usageOfResponse(event.response?.usage) ?? acc.usage;
      acc.error = event.response?.error?.message ?? 'The provider failed while streaming';
      return '';
    case 'error':
      acc.error = event.message ?? 'The provider failed while streaming';
      return '';
    default:
      return '';
  }
}
