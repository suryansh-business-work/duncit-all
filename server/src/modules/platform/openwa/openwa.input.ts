import { z } from 'zod';
import { CHAT_ID_HELP, chatIdHelpFor, parseChatId, type WaChatKind } from '@modules/crm/whatsapp/whatsapp.chat-id';
import { normalizePhone } from '@modules/crm/whatsapp/whatsapp.phone';
import type { Capability, JsonSchemaNode } from './capabilities/registry';

/**
 * The arguments of one capability, from the schema the gateway publishes, with Duncit's rules on top:
 *  - `sessionId` is never typed: `account_id` names a linked account and the server finds its session;
 *  - a chat, group, contact or channel is named the way every Duncit tool names one (CHAT_ID_HELP) and
 *    sent to the gateway in its own form;
 *  - files are sent as https links only (no base64 through an AI client), and the gateway is never asked
 *    to inline media into an answer;
 *  - an argument the gateway does not know is refused, not passed on.
 */

/** Path parameters that name a chat, and the kinds each accepts. */
const CHAT_PARAMS: Readonly<Record<string, readonly WaChatKind[] | null>> = {
  chatId: null,
  groupId: ['GROUP'],
  channelId: ['CHANNEL'],
  contactId: ['PERSON', 'LID'],
};
/** Body fields that name a chat. */
const CHAT_FIELDS = ['chatId', 'toChatId', 'fromChatId'] as const;
/** Never accepted from a caller: the media goes by link. */
const DROPPED_FIELDS = new Set(['base64']);
/** Query flags forced off: an answer never carries a file. */
const FORCED_QUERY: Readonly<Record<string, boolean>> = { inlineMedia: false, includeMedia: false };
const PLAIN_PARAM_MAX = 256;

export const ACCOUNT_ARG = 'account_id';

export interface SplitInput {
  accountId: string | null;
  path: Record<string, string>;
  query: Record<string, string | number | boolean>;
  body: Record<string, unknown> | null;
  /** Every chat the call names, in the gateway's form, for the scope checks. */
  chats: { jid: string; kind: string }[];
}

function chatSchema(name: string, kinds: readonly WaChatKind[] | null) {
  const help = kinds ? chatIdHelpFor(kinds) : CHAT_ID_HELP;
  return z
    .string()
    .max(PLAIN_PARAM_MAX)
    .describe(`${name}: ${help}`)
    .refine((value) => {
      const chat = parseChatId(value);
      return !!chat && (!kinds || kinds.includes(chat.kind));
    }, kinds ? `${name} must be a ${kinds.join(' or ').toLowerCase()} id. ${help}` : help);
}

function pathParamSchema(name: string) {
  if (name in CHAT_PARAMS) return chatSchema(name, CHAT_PARAMS[name]);
  if (name === 'number') {
    return z
      .string()
      .describe('A phone number with country code, digits only.')
      .refine((value) => normalizePhone(value).valid, 'Enter a valid phone number (8–15 digits, with country code).');
  }
  return z.string().trim().min(1).max(PLAIN_PARAM_MAX).describe(name);
}

/** An https link with no credentials in it. */
const httpsUrl = z
  .string()
  .max(2_048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'The file link must be a plain https address.')
  .describe('An https link to the file.');

function propertySchema(name: string, node: JsonSchemaNode, inBody: boolean): z.ZodType {
  if ((CHAT_FIELDS as readonly string[]).includes(name)) return chatSchema(name, null);
  if (inBody && name === 'url') return httpsUrl;
  return z.fromJSONSchema(node as Parameters<typeof z.fromJSONSchema>[0]);
}

/** Where a capability takes a session as a filter rather than in its path (audit, search, redrive). */
export function sessionFilterOf(capability: Capability): 'path' | 'query' | 'body' | null {
  if (capability.input?.path.includes('sessionId')) return 'path';
  if (capability.input?.query?.properties?.sessionId) return 'query';
  if (capability.input?.body?.properties?.sessionId) return 'body';
  return null;
}

function objectShape(node: JsonSchemaNode | null, inBody: boolean, skip: ReadonlySet<string>): Record<string, z.ZodType> {
  const shape: Record<string, z.ZodType> = {};
  const required = new Set(node?.required ?? []);
  for (const [name, child] of Object.entries(node?.properties ?? {})) {
    if (skip.has(name)) continue;
    const schema = propertySchema(name, child, inBody);
    shape[name] = required.has(name) ? schema : schema.optional();
  }
  return shape;
}

const queryShapeOf = (capability: Capability) =>
  objectShape(capability.input?.query ?? null, false, new Set([...Object.keys(FORCED_QUERY), 'sessionId']));
const bodyShapeOf = (capability: Capability) => objectShape(capability.input?.body ?? null, true, new Set([...DROPPED_FIELDS, 'sessionId']));

const ACCOUNT_IN_PATH = 'The linked WhatsApp account (openwa_accounts); left out, the first connected one.';
const ACCOUNT_AS_FILTER = 'Only this linked WhatsApp account (openwa_accounts); left out, every account.';

/** The schema a call to this capability is checked against, and which an MCP client is shown. */
export function inputSchemaOf(capability: Capability): z.ZodObject {
  const shape: Record<string, z.ZodType> = {};
  const filter = sessionFilterOf(capability);
  if (filter) {
    shape[ACCOUNT_ARG] = z
      .string()
      .trim()
      .max(64)
      .optional()
      .describe(filter === 'path' ? ACCOUNT_IN_PATH : ACCOUNT_AS_FILTER);
  }
  for (const name of capability.input?.path ?? []) {
    if (name !== 'sessionId') shape[name] = pathParamSchema(name);
  }
  return z.object({ ...shape, ...queryShapeOf(capability), ...bodyShapeOf(capability) }).strict();
}

const cache = new Map<string, z.ZodObject>();

/** Built once per capability. */
export function cachedInputSchema(capability: Capability): z.ZodObject {
  const hit = cache.get(capability.op);
  if (hit) return hit;
  const schema = inputSchemaOf(capability);
  cache.set(capability.op, schema);
  return schema;
}

const CHAT_FIELD_SET: ReadonlySet<string> = new Set(CHAT_FIELDS);

/** Collects every chat the arguments name, normalised, for the chat and consent checks. */
function chatCollector(chats: SplitInput['chats']) {
  return (raw: unknown) => {
    const chat = parseChatId(typeof raw === 'string' ? raw : null);
    if (chat) chats.push({ jid: chat.jid, kind: chat.kind });
    return chat;
  };
}

type NoteChat = ReturnType<typeof chatCollector>;

function pathOf(capability: Capability, args: Record<string, unknown>, noteChat: NoteChat): Record<string, string> {
  const path: Record<string, string> = {};
  for (const name of capability.input?.path ?? []) {
    if (name === 'sessionId') continue;
    const value = String(args[name]);
    const chat = name in CHAT_PARAMS ? noteChat(value) : null;
    path[name] = chat?.jid ?? (name === 'number' ? normalizePhone(value).phone : value);
  }
  return path;
}

/** A given field, its chat id normalised. */
const fieldValue = (name: string, value: unknown, noteChat: NoteChat): unknown => (CHAT_FIELD_SET.has(name) ? noteChat(value)?.jid : undefined) ?? value;

function queryOf(capability: Capability, args: Record<string, unknown>, noteChat: NoteChat): SplitInput['query'] {
  const query: SplitInput['query'] = {};
  for (const name of Object.keys(capability.input?.query?.properties ?? {})) {
    if (name in FORCED_QUERY) query[name] = FORCED_QUERY[name];
    else if (name !== 'sessionId' && args[name] !== undefined) query[name] = fieldValue(name, args[name], noteChat) as string | number | boolean;
  }
  return query;
}

function bodyOf(capability: Capability, args: Record<string, unknown>, noteChat: NoteChat): Record<string, unknown> | null {
  if (!capability.input?.body) return null;
  const body: Record<string, unknown> = {};
  for (const name of Object.keys(capability.input.body.properties ?? {})) {
    if (name !== 'sessionId' && args[name] !== undefined) body[name] = fieldValue(name, args[name], noteChat);
  }
  return body;
}

/** The checked arguments put back where the gateway expects them. */
export function splitInput(capability: Capability, args: Record<string, unknown>): SplitInput {
  const chats: SplitInput['chats'] = [];
  const noteChat = chatCollector(chats);
  const path = pathOf(capability, args, noteChat);
  const query = queryOf(capability, args, noteChat);
  const body = bodyOf(capability, args, noteChat);
  const raw = args[ACCOUNT_ARG];
  return { accountId: typeof raw === 'string' && raw ? raw : null, path, query, body, chats };
}

/** The gateway path with every placeholder filled in and encoded. */
export function fillPath(capability: Capability, sessionId: string | null, path: Record<string, string>): string {
  return capability.path.replaceAll(/\{(\w+)\}/g, (_all, name: string) =>
    encodeURIComponent(name === 'sessionId' ? (sessionId ?? '') : (path[name] ?? ''))
  );
}
