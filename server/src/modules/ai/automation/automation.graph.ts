import {
  DEFAULT_PROVIDER,
  type AutomationChannel,
  type AutomationEdge,
  type AutomationGraph,
  type AutomationNode,
  type WhatsappProvider,
} from './automation.model';
import { ONBOARDING_ACTION_EXITS, isOnboardingAction } from './bot/bot.onboarding.actions';

/**
 * The node contract — what each kind of step is, which channel offers it, and
 * what a saved one must carry before the flow may run.
 *
 * The AI portal keeps the same list for its palette. The server's copy is the
 * one that decides: a flow is refused activation on what is here, never on
 * what a screen happened to draw.
 */

export const NODE_KINDS = [
  'trigger',
  'send_whatsapp',
  'send_email',
  'ai_compose',
  'ai_classify',
  'condition',
  'wait_for_reply',
  'delay',
  'set_variable',
  'http_request',
  'send_text',
  'send_media',
  'keyword_router',
  'handover',
  'onboarding_action',
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

const KIND_SET: ReadonlySet<string> = new Set(NODE_KINDS);
export const isNodeKind = (kind: string): kind is NodeKind => KIND_SET.has(kind);

/** The steps every WhatsApp bot has, whichever provider it talks through. */
const WHATSAPP_COMMON: readonly NodeKind[] = [
  'trigger',
  'send_text',
  'ai_compose',
  'ai_classify',
  'keyword_router',
  'condition',
  'wait_for_reply',
  'delay',
  'set_variable',
  'http_request',
  'handover',
];

/**
 * What each WhatsApp provider adds. AiSensy sends approved templates (and session
 * text inside the 24-hour window); OpenWA sends any message, files included, but
 * has no templates — an AiSensy campaign cannot go out through a QR-linked number.
 */
const PROVIDER_KINDS: Record<WhatsappProvider, ReadonlySet<NodeKind>> = {
  AISENSY: new Set<NodeKind>([...WHATSAPP_COMMON, 'send_whatsapp']),
  // The onboarding engine's steps run only on OpenWA: the onboarding assistant never uses AiSensy.
  OPENWA: new Set<NodeKind>([...WHATSAPP_COMMON, 'send_media', 'onboarding_action']),
};

const EMAIL_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'trigger',
  'send_email',
  'ai_compose',
  'ai_classify',
  'condition',
  'delay',
  'set_variable',
  'http_request',
]);

/** The kinds a flow may use. A WhatsApp flow never sends email and vice versa. */
export function kindsFor(channel: AutomationChannel, provider: WhatsappProvider = DEFAULT_PROVIDER): ReadonlySet<NodeKind> {
  return channel === 'WHATSAPP' ? PROVIDER_KINDS[provider] : EMAIL_KINDS;
}

export const TRIGGERS_BY_CHANNEL: Record<AutomationChannel, readonly string[]> = {
  WHATSAPP: ['INBOUND_MESSAGE', 'MANUAL'],
  EMAIL: ['INBOUND_EMAIL', 'MANUAL'],
};

export const CONDITION_OPS = ['contains', 'equals', 'starts_with', 'matches', 'is_empty', 'not_empty'] as const;
export const DELAY_UNITS = ['MINUTES', 'HOURS', 'DAYS'] as const;
export const HTTP_METHODS = ['POST', 'GET'] as const;
export const MEDIA_KINDS = ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] as const;
export const TEXT_LIMIT = 4096;
export const CAPTION_LIMIT = 1024;
export const MAX_ROUTES = 10;
/** The largest single pause: a long drip is several delay steps, not one. */
export const MAX_DELAY_AMOUNT = 10_000;
export const MAX_WAIT_HOURS = 720;

export const VARIABLE_NAME = /^[A-Za-z_]\w{0,63}$/;

export interface GraphIssue {
  node_id: string | null;
  message: string;
}

/** A JSON scalar: the only node-data values whose String() reads as what was saved. */
function isScalar(v: unknown): v is string | number | boolean | bigint {
  const kind = typeof v;
  return kind === 'string' || kind === 'number' || kind === 'boolean' || kind === 'bigint';
}

/** A value as text: a scalar as written; absent or object-shaped is blank, never "[object Object]". */
export const scalarText = (v: unknown): string => (isScalar(v) ? String(v) : '');
/** A node-data or API field as trimmed text. */
export const str = (v: unknown): string => scalarText(v).trim();
/** A node-data list as trimmed texts; anything but an array is empty. */
export const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(str) : []);

/** The exits a node offers, by kind and data — what an edge's source_handle may name. */
export function exitsOf(node: AutomationNode): string[] {
  switch (node.kind) {
    case 'condition':
      return ['yes', 'no'];
    case 'wait_for_reply':
      return ['reply', 'timeout'];
    case 'ai_classify': {
      const labels = list(node.data.labels).filter(Boolean);
      return [...labels.map((_label, index) => `label:${index}`), 'other'];
    }
    case 'keyword_router':
      return [...routesOf(node).map((_route, index) => `route:${index}`), 'other'];
    case 'handover':
      return [];
    case 'onboarding_action': {
      const action = str(node.data.action);
      return isOnboardingAction(action) ? [...ONBOARDING_ACTION_EXITS[action]] : ['next'];
    }
    default:
      return ['next'];
  }
}

function checkTrigger(node: AutomationNode, channel: AutomationChannel, out: GraphIssue[]) {
  const trigger = str(node.data.trigger);
  if (!TRIGGERS_BY_CHANNEL[channel].includes(trigger)) {
    out.push({ node_id: node.id, message: 'Pick what starts the flow' });
  }
  if (trigger === 'INBOUND_EMAIL' && !str(node.data.mailbox)) {
    out.push({ node_id: node.id, message: 'Pick the mailbox the flow listens on' });
  }
}

function checkSendWhatsapp(node: AutomationNode, out: GraphIssue[]) {
  if (!str(node.data.campaign_name)) out.push({ node_id: node.id, message: 'Pick an AiSensy campaign' });
  const params = list(node.data.template_params);
  const blank = params.findIndex((param) => !param);
  if (blank >= 0) out.push({ node_id: node.id, message: `Fill template variable ${blank + 1}` });
}

/** A keyword router's routes, each a comma-separated keyword list. */
export function routesOf(node: AutomationNode): string[] {
  const rows = Array.isArray(node.data.routes) ? node.data.routes : [];
  return rows.map((row) => str((row as { keywords?: unknown } | null)?.keywords));
}

function checkSendText(node: AutomationNode, out: GraphIssue[]) {
  const text = str(node.data.text);
  if (!text) out.push({ node_id: node.id, message: 'Write the message' });
  if (text.length > TEXT_LIMIT) out.push({ node_id: node.id, message: `A message takes up to ${TEXT_LIMIT} characters` });
}

function checkSendMedia(node: AutomationNode, out: GraphIssue[]) {
  if (!(MEDIA_KINDS as readonly string[]).includes(str(node.data.media_kind))) {
    out.push({ node_id: node.id, message: 'Pick what kind of file to send' });
  }
  const url = str(node.data.media_url);
  if (!/^https:\/\/\S+$/i.test(url) && !/^\{\{[\w.]+\}\}$/.test(url)) {
    out.push({ node_id: node.id, message: 'Give the file as an https:// link or a {{variable}}' });
  }
  if (str(node.data.caption).length > CAPTION_LIMIT) {
    out.push({ node_id: node.id, message: `A caption takes up to ${CAPTION_LIMIT} characters` });
  }
}

function checkRouter(node: AutomationNode, out: GraphIssue[]) {
  const routes = routesOf(node);
  if (routes.length < 1 || routes.length > MAX_ROUTES) {
    out.push({ node_id: node.id, message: `Add 1 to ${MAX_ROUTES} keyword routes` });
  }
  const blank = routes.findIndex((keywords) => !keywords);
  if (blank >= 0) out.push({ node_id: node.id, message: `Give route ${blank + 1} its keywords` });
}

function checkSendEmail(node: AutomationNode, out: GraphIssue[]) {
  if (!str(node.data.template_slug)) out.push({ node_id: node.id, message: 'Pick an email template' });
}

function checkAi(node: AutomationNode, out: GraphIssue[]) {
  if (!str(node.data.instructions)) out.push({ node_id: node.id, message: 'Tell the model what to do' });
  if (node.kind === 'ai_compose' && !VARIABLE_NAME.test(str(node.data.output_var))) {
    out.push({ node_id: node.id, message: 'Name the output variable (letters, numbers, underscores)' });
  }
  if (node.kind === 'ai_classify' && list(node.data.labels).filter(Boolean).length < 2) {
    out.push({ node_id: node.id, message: 'Add at least two labels' });
  }
}

function checkCondition(node: AutomationNode, out: GraphIssue[]) {
  if (!str(node.data.variable)) out.push({ node_id: node.id, message: 'Name the variable to check' });
  if (!(CONDITION_OPS as readonly string[]).includes(str(node.data.operator))) {
    out.push({ node_id: node.id, message: 'Pick an operator' });
  }
}

function checkDelay(node: AutomationNode, out: GraphIssue[]) {
  const amount = Number(node.data.amount);
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_DELAY_AMOUNT) {
    out.push({ node_id: node.id, message: `Wait for a whole number from 1 to ${MAX_DELAY_AMOUNT}` });
  }
  if (!(DELAY_UNITS as readonly string[]).includes(str(node.data.unit))) {
    out.push({ node_id: node.id, message: 'Pick a unit' });
  }
}

function checkWait(node: AutomationNode, out: GraphIssue[]) {
  const hours = Number(node.data.timeout_hours);
  if (!Number.isFinite(hours) || hours < 1 || hours > MAX_WAIT_HOURS) {
    out.push({ node_id: node.id, message: `Give up after 1 to ${MAX_WAIT_HOURS} hours` });
  }
}

function checkSetVariable(node: AutomationNode, out: GraphIssue[]) {
  if (!VARIABLE_NAME.test(str(node.data.name))) {
    out.push({ node_id: node.id, message: 'Name the variable (letters, numbers, underscores)' });
  }
}

function checkHttp(node: AutomationNode, out: GraphIssue[]) {
  if (!/^https:\/\/\S+$/i.test(str(node.data.url))) {
    out.push({ node_id: node.id, message: 'Enter an https:// URL' });
  }
  if (!(HTTP_METHODS as readonly string[]).includes(str(node.data.method))) {
    out.push({ node_id: node.id, message: 'Pick a method' });
  }
}

const CHECKS: Record<NodeKind, (node: AutomationNode, channel: AutomationChannel, out: GraphIssue[]) => void> = {
  trigger: checkTrigger,
  send_whatsapp: (node, _channel, out) => checkSendWhatsapp(node, out),
  send_email: (node, _channel, out) => checkSendEmail(node, out),
  ai_compose: (node, _channel, out) => checkAi(node, out),
  ai_classify: (node, _channel, out) => checkAi(node, out),
  condition: (node, _channel, out) => checkCondition(node, out),
  wait_for_reply: (node, _channel, out) => checkWait(node, out),
  delay: (node, _channel, out) => checkDelay(node, out),
  set_variable: (node, _channel, out) => checkSetVariable(node, out),
  http_request: (node, _channel, out) => checkHttp(node, out),
  send_text: (node, _channel, out) => checkSendText(node, out),
  send_media: (node, _channel, out) => checkSendMedia(node, out),
  keyword_router: (node, _channel, out) => checkRouter(node, out),
  handover: () => undefined,
  onboarding_action: (node, _channel, out) => {
    if (!isOnboardingAction(str(node.data.action))) out.push({ node_id: node.id, message: 'Pick an onboarding action' });
  },
};

/** Every node an edge walk from the trigger can reach. */
function reachable(trigger: AutomationNode, edges: AutomationEdge[]): Set<string> {
  const seen = new Set<string>([trigger.id]);
  const queue = [trigger.id];
  while (queue.length) {
    const current = queue.shift() as string;
    for (const edge of edges) {
      if (edge.source === current && !seen.has(edge.target)) {
        seen.add(edge.target);
        queue.push(edge.target);
      }
    }
  }
  return seen;
}

/**
 * Everything wrong with a graph, node by node. Empty means the flow may run.
 *
 * A draft may be saved with any of these outstanding; activation and a test
 * run are refused until the list is empty. The messages are for the operator
 * and name the fix, not the rule.
 */
export function validateGraph(
  graph: AutomationGraph,
  channel: AutomationChannel,
  provider: WhatsappProvider = DEFAULT_PROVIDER
): GraphIssue[] {
  const out: GraphIssue[] = [];
  const triggers = graph.nodes.filter((node) => node.kind === 'trigger');
  if (triggers.length !== 1) out.push({ node_id: null, message: 'A flow has exactly one trigger' });
  checkNodes(graph, channel, provider, out);
  checkEdges(graph, out);
  if (triggers.length === 1) checkConnected(graph, triggers[0], out);
  return out;
}

const PROVIDER_NAMES: Record<WhatsappProvider, string> = { AISENSY: 'AiSensy', OPENWA: 'OpenWA' };

/** What the builder calls a graph: an email flow, an AiSensy bot or an OpenWA bot. */
const graphName = (channel: AutomationChannel, provider: WhatsappProvider): string =>
  channel === 'WHATSAPP' ? `an ${PROVIDER_NAMES[provider]} bot` : 'an email flow';

/** Every step is one this channel offers, and is filled in. */
function checkNodes(graph: AutomationGraph, channel: AutomationChannel, provider: WhatsappProvider, out: GraphIssue[]) {
  const allowed = kindsFor(channel, provider);
  for (const node of graph.nodes) {
    if (!isNodeKind(node.kind) || !allowed.has(node.kind)) {
      out.push({ node_id: node.id, message: `This step is not available on ${graphName(channel, provider)}` });
      continue;
    }
    CHECKS[node.kind](node, channel, out);
  }
}

/** Every arrow joins two real steps, and no exit leads to two of them. */
function checkEdges(graph: AutomationGraph, out: GraphIssue[]) {
  const ids = new Set(graph.nodes.map((node) => node.id));
  const seenEdges = new Set<string>();
  for (const edge of graph.edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) {
      out.push({ node_id: null, message: 'An arrow points at a step that no longer exists' });
      continue;
    }
    const key = `${edge.source}:${edge.source_handle}`;
    if (seenEdges.has(key)) out.push({ node_id: edge.source, message: 'One exit leads to two steps' });
    seenEdges.add(key);
  }
}

/** Every step is reachable from the one trigger, and the trigger leads somewhere. */
function checkConnected(graph: AutomationGraph, trigger: AutomationNode, out: GraphIssue[]) {
  const live = reachable(trigger, graph.edges);
  for (const node of graph.nodes) {
    if (!live.has(node.id)) out.push({ node_id: node.id, message: 'This step is not connected to the flow' });
  }
  if (graph.nodes.length > 1 && !graph.edges.some((edge) => edge.source === trigger.id)) {
    out.push({ node_id: trigger.id, message: 'Connect the trigger to a first step' });
  }
}

/** The graph as the API received it, with every field coerced to its shape. */
export function normalizeGraph(input: {
  nodes?: Array<{ id: string; kind: string; x?: number | null; y?: number | null; data?: string | null }> | null;
  edges?: Array<{ id: string; source: string; source_handle?: string | null; target: string }> | null;
}): AutomationGraph {
  const nodes: AutomationNode[] = (input.nodes ?? []).slice(0, 200).map((node) => ({
    id: str(node.id).slice(0, 64),
    kind: str(node.kind),
    x: Number.isFinite(Number(node.x)) ? Number(node.x) : 0,
    y: Number.isFinite(Number(node.y)) ? Number(node.y) : 0,
    data: parseData(node.data),
  }));
  const edges: AutomationEdge[] = (input.edges ?? []).slice(0, 400).map((edge) => ({
    id: str(edge.id).slice(0, 64),
    source: str(edge.source),
    source_handle: str(edge.source_handle) || 'next',
    target: str(edge.target),
  }));
  return { nodes, edges };
}

function parseData(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** What the list page shows under Trigger. */
export function triggerOf(graph: AutomationGraph): string {
  const trigger = graph.nodes.find((node) => node.kind === 'trigger');
  return str(trigger?.data.trigger);
}
