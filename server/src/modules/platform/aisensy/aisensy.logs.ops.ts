/**
 * What an AiSensy log row is about: a stable operation name for each call, the
 * URL path without its query string, and the ids a reader searches by — read
 * off the request, the path and the answer, never trusted beyond being text.
 */

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const textOf = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** The ids a log row can be searched by; each is empty when the call did not carry it. */
export interface CorrelationIds {
  campaign_id?: string;
  campaign_name?: string;
  template_id?: string;
  template_name?: string;
  message_id?: string;
}

interface OperationRule {
  method: string;
  path: string;
  /** The path is a prefix: an id follows it. */
  prefix?: boolean;
  operation: string;
}

/** Every Project API call the server makes, by verb and path (aisensy.project / .insights / .session). */
const PROJECT_OPERATIONS: readonly OperationRule[] = [
  { method: 'GET', path: '', operation: 'project.get' },
  { method: 'POST', path: 'campaigns', operation: 'campaign.list' },
  { method: 'POST', path: 'campaign/api', operation: 'campaign.create' },
  { method: 'GET', path: 'campaign/audience/', prefix: true, operation: 'campaign.audience' },
  { method: 'POST', path: 'campaign/analytics/', prefix: true, operation: 'campaign.analytics' },
  { method: 'GET', path: 'wa_template/', operation: 'template.list' },
  { method: 'POST', path: 'wa_template/', operation: 'template.create' },
  { method: 'DELETE', path: 'wa_template/', prefix: true, operation: 'template.delete' },
  { method: 'POST', path: 'messages', operation: 'message.send' },
];

/** The campaign send through the campaign key (aisensy.gateway). */
export const CAMPAIGN_SEND = 'campaign.send';

const withoutQuery = (path: string): string => path.split('?')[0];

const matches = (rule: OperationRule, method: string, path: string): boolean =>
  rule.method === method && (rule.prefix ? path.startsWith(rule.path) && path.length > rule.path.length : path === rule.path);

/** The stable name of one Project API call; an unknown call is named by its verb. */
export function projectOperation(method: string, path: string): string {
  const bare = withoutQuery(path);
  const rule = PROJECT_OPERATIONS.find((candidate) => matches(candidate, method, bare));
  return rule?.operation ?? `project.${method.toLowerCase()}`;
}

/** The path of a URL, without host or query string — the query is never stored. */
export function urlPath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return withoutQuery(url);
  }
}

/** The id that follows a prefix path, decoded. */
const idAfter = (path: string, prefix: string): string => {
  const bare = withoutQuery(path);
  if (!bare.startsWith(prefix)) return '';
  try {
    return decodeURIComponent(bare.slice(prefix.length));
  } catch {
    return bare.slice(prefix.length);
  }
};

/**
 * The message id out of a Project API "send message" answer, whichever of its
 * two shapes AiSensy used: `{messages: [{id}]}`, the same under `data`, or a
 * bare `{id}`.
 */
export function messageIdOf(answer: unknown): string {
  const root = isRow(answer) && isRow(answer.data) ? answer.data : answer;
  if (!isRow(root)) return '';
  const first = Array.isArray(root.messages) ? root.messages[0] : null;
  const id = isRow(first) ? first.id : root.id;
  return typeof id === 'string' ? id : '';
}

/** The ids one Project API call carries, read off its path, its body and its answer. */
export function projectIds(operation: string, path: string, body: unknown, answer: unknown): CorrelationIds {
  const request = isRow(body) ? body : {};
  return {
    campaign_id: idAfter(path, 'campaign/audience/') || idAfter(path, 'campaign/analytics/'),
    campaign_name: textOf(request.campaign_name),
    template_id: operation === 'template.delete' ? idAfter(path, 'wa_template/') : '',
    template_name: textOf(request.template_name) || (operation === 'template.create' ? textOf(request.name) : ''),
    message_id: operation === 'message.send' ? messageIdOf(answer) : '',
  };
}

const MESSAGE_ID_KEYS = ['submitted_message_id', 'submittedMessageId', 'messageId', 'message_id', 'wamid'] as const;
const CAMPAIGN_ID_KEYS = ['campaign_id', 'campaignId'] as const;

/** The first text value under one of `keys`, searching `depth` levels into objects and arrays. */
function findText(value: unknown, keys: readonly string[], depth: number): string {
  if (Array.isArray(value)) return depth > 0 ? firstFound(value, keys, depth - 1) : '';
  if (!isRow(value)) return '';
  const here = keys.map((key) => textOf(value[key])).find(Boolean);
  if (here || depth === 0) return here ?? '';
  return firstFound(Object.values(value), keys, depth - 1);
}

function firstFound(values: readonly unknown[], keys: readonly string[], depth: number): string {
  for (const value of values) {
    const found = findText(value, keys, depth);
    if (found) return found;
  }
  return '';
}

/** Meta's own message id: `entry[].changes[].value.messages[0].id` or `.statuses[0].id`. */
function metaMessageId(payload: Row): string {
  const entry = Array.isArray(payload.entry) ? payload.entry[0] : null;
  const change = isRow(entry) && Array.isArray(entry.changes) ? entry.changes[0] : null;
  const value = isRow(change) ? change.value : null;
  if (!isRow(value)) return '';
  const list = Array.isArray(value.messages) ? value.messages : value.statuses;
  const first = Array.isArray(list) ? list[0] : null;
  return isRow(first) ? textOf(first.id) : '';
}

/** The message and campaign ids a webhook post carries, wherever AiSensy put them. */
export function webhookIds(payload: unknown): Pick<CorrelationIds, 'message_id' | 'campaign_id'> {
  if (!isRow(payload)) return { message_id: '', campaign_id: '' };
  return {
    message_id: metaMessageId(payload) || findText(payload, MESSAGE_ID_KEYS, 4),
    campaign_id: findText(payload, CAMPAIGN_ID_KEYS, 4),
  };
}
