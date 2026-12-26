import type { FieldSpec, NodeKind } from './nodeKinds';
import { asText, isEmpty } from './values';

/**
 * The social steps: WhatsApp, Instagram, Facebook and boosts, each one Duncit
 * tool behind a plain form. A step only names its tool and fills its arguments
 * here; it runs through the same gate as a "Duncit action" (engine/toolCall),
 * so permissions, approvals, tests and history are the same.
 */

export type Settings = Readonly<Record<string, unknown>>;

const HTTPS_LINK = 'The https link of the file.';

const TO_FIELD: FieldSpec = { name: 'to', type: 'VALUE', required: true, template: true, help: 'A phone number with country code, or a chat id: …@g.us for a group. {{event.chat_id}} answers where the message came from.' };

export const ACTION_KINDS: readonly NodeKind[] = [
  {
    kind: 'whatsapp_send',
    group: 'SOCIAL',
    label: 'Send on WhatsApp',
    description: 'Sends words, a picture, a video, a file or a poll from a linked WhatsApp number to a person or a group.',
    executes: true,
    fields: [
      { name: 'account_id', type: 'VALUE', required: true, template: true, help: 'The linked number to send from, by its id in openwa_accounts.' },
      TO_FIELD,
      { name: 'content', type: 'SELECT', options: ['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT', 'POLL'], default: 'TEXT', help: 'What to send.' },
      { name: 'text', type: 'LONG_TEXT', required: true, template: true, help: 'The words, the caption, or the question of a poll.' },
      { name: 'url', type: 'VALUE', template: true, help: `Picture, video or file: ${HTTPS_LINK}` },
      { name: 'choices', type: 'LIST', default: [], template: true, help: 'Poll: 2 to 12 answers.' },
      { name: 'many_answers', type: 'BOOLEAN', default: false, help: 'Poll: a person may pick more than one.' },
      { name: 'reply_to', type: 'VALUE', template: true, help: 'The message it answers: {{event.id}}.' },
    ],
  },
  {
    kind: 'social_post',
    group: 'SOCIAL',
    label: 'Post on social media',
    description: 'Saves, schedules or publishes a picture, video, reel or story on the connected accounts. The Publishing Guard still applies.',
    executes: true,
    fields: [
      { name: 'account_ids', type: 'LIST', required: true, default: [], template: true, help: 'The accounts to post on, by their ids in marketing_social_accounts.' },
      { name: 'post_type', type: 'SELECT', options: ['FEED', 'REEL', 'STORY'], default: 'FEED', help: 'Reels and stories are for Instagram only.' },
      { name: 'text', type: 'LONG_TEXT', required: true, template: true, help: 'The caption.' },
      { name: 'url', type: 'VALUE', template: true, help: 'The picture or video, from Duncit’s own media. Copy any other link in first with uploads_import_upload_from_url. Instagram needs one.' },
      { name: 'media_type', type: 'SELECT', options: ['IMAGE', 'VIDEO'], default: 'IMAGE', help: 'What the link holds.' },
      { name: 'publish', type: 'SELECT', options: ['DRAFT', 'SCHEDULE', 'NOW'], default: 'DRAFT', help: 'Save it, send it at a time, or publish it now.' },
      { name: 'scheduled_at', type: 'VALUE', template: true, help: 'SCHEDULE: an ISO date and time.' },
      { name: 'first_comment', type: 'LONG_TEXT', template: true, help: 'Posted under it on Instagram once it is out.' },
    ],
  },
  {
    kind: 'social_reply',
    group: 'SOCIAL',
    label: 'Reply on social media',
    description: 'Answers a comment, or writes in a direct message chat, on Instagram or Facebook.',
    executes: true,
    fields: [
      { name: 'reply_on', type: 'SELECT', options: ['COMMENT', 'DIRECT_MESSAGE'], default: 'COMMENT', help: 'A comment, or a direct message chat.' },
      { name: 'target_id', type: 'VALUE', required: true, template: true, help: 'The comment, or the chat, by its Duncit id: {{event.id}} for a comment, {{event.chat_id}} for a direct message.' },
      { name: 'text', type: 'LONG_TEXT', required: true, template: true, help: 'The answer.' },
    ],
  },
  {
    kind: 'boost_create',
    group: 'SOCIAL',
    label: 'Prepare a boost',
    description: 'Makes a Meta ad from an Instagram post, paused, within a budget this workflow can never pass. It spends nothing until "Start or pause a boost".',
    executes: true,
    fields: [
      { name: 'account_id', type: 'VALUE', required: true, template: true, help: 'The Instagram account, from marketing_social_boostable_posts.' },
      { name: 'media_id', type: 'VALUE', required: true, template: true, help: 'The post, from marketing_social_boostable_posts.' },
      { name: 'goal', type: 'SELECT', options: ['REACH', 'TRAFFIC'], default: 'REACH', help: 'Reach many people, or bring visits to a link.' },
      { name: 'link_url', type: 'VALUE', template: true, help: 'TRAFFIC: the https link.' },
      { name: 'budget', type: 'NUMBER', required: true, min: 1, help: 'What this boost may spend in all its days together, in the ad account’s currency. Taxes come on top.' },
      { name: 'budget_limit', type: 'NUMBER', required: true, min: 1, help: 'What every boost this workflow ever makes may spend together. At the limit it makes no more.' },
      { name: 'days', type: 'NUMBER', required: true, min: 1, max: 30, default: 3, help: 'How many days it runs once started.' },
      { name: 'cities', type: 'VALUE', required: true, template: true, help: 'The cities: the answer of a marketing_social_boost_cities step.' },
      { name: 'age_min', type: 'NUMBER', required: true, min: 18, max: 65, default: 18, help: 'Youngest age.' },
      { name: 'age_max', type: 'NUMBER', required: true, min: 18, max: 65, default: 45, help: 'Oldest age.' },
    ],
  },
  {
    kind: 'boost_switch',
    group: 'SOCIAL',
    label: 'Start or pause a boost',
    description: 'START switches a prepared boost on and spends real money from the ad account. PAUSE stops the spending.',
    executes: true,
    fields: [
      { name: 'action', type: 'SELECT', options: ['START', 'PAUSE'], default: 'PAUSE', help: 'START spends money.' },
      { name: 'boost_id', type: 'VALUE', required: true, template: true, help: 'The boost: {{steps.boost_create.id}}.' },
    ],
  },
];

const WHATSAPP_TOOLS: Readonly<Record<string, string>> = {
  TEXT: 'openwa_message_send_text',
  IMAGE: 'openwa_message_send_image',
  VIDEO: 'openwa_message_send_video',
  DOCUMENT: 'openwa_message_send_document',
  POLL: 'openwa_message_send_poll',
};

/** The Duncit tool a social step runs, by its settings; '' for any other kind of step. */
export function actionTool(kind: string, config: Settings): string {
  switch (kind) {
    case 'whatsapp_send':
      if (config.content === 'TEXT' && !isEmpty(config.reply_to)) return 'openwa_message_reply';
      return WHATSAPP_TOOLS[asText(config.content)] ?? '';
    case 'social_post':
      return 'marketing_create_scheduled_social_post';
    case 'social_reply':
      return config.reply_on === 'DIRECT_MESSAGE' ? 'marketing_send_social_message' : 'marketing_reply_to_social_comment';
    case 'boost_create':
      return 'marketing_create_social_boost';
    case 'boost_switch':
      return config.action === 'START' ? 'marketing_start_social_boost' : 'marketing_pause_social_boost';
    default:
      return '';
  }
}

/** The tool one step may be trusted with; '' when there is nothing to trust. */
export function trustedToolOf(node: { kind: string; config: Settings } | undefined): string {
  if (!node) return '';
  if (node.kind === 'http_request') return 'http_request';
  return actionTool(node.kind, node.config) || asText(node.config.tool);
}

const SPENDING_TOOLS: ReadonlySet<string> = new Set(['marketing_create_social_boost', 'marketing_start_social_boost']);

/** The steps that decide what is spent, as one text: when it changes, a person's earlier word no longer covers it. */
export function spendingOf(nodes: readonly { id: string; kind: string; config: Settings }[]): string {
  return JSON.stringify(nodes.filter((node) => SPENDING_TOOLS.has(trustedToolOf(node))).map((node) => [node.id, node.kind, node.config]));
}

/** Only what was filled in: an empty setting is left out, not sent as nothing. */
const filled = (args: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(args).filter(([, value]) => !isEmpty(value)));

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value.flat() : [value]).filter((one) => !isEmpty(one));

function whatsappArgs(c: Settings): Record<string, unknown> {
  const chat = { account_id: c.account_id, chatId: asText(c.to), quotedMessageId: c.reply_to };
  if (c.content === 'TEXT') return filled({ ...chat, text: asText(c.text) });
  if (c.content === 'POLL') return filled({ ...chat, name: asText(c.text), options: list(c.choices).map(asText), allowMultipleAnswers: c.many_answers === true });
  return filled({ ...chat, url: c.url, caption: asText(c.text) });
}

function postArgs(c: Settings, onceKey: string): Record<string, unknown> {
  const media = isEmpty(c.url) ? undefined : [{ url: c.url, type: c.media_type }];
  const scheduled_at = c.publish === 'SCHEDULE' ? c.scheduled_at : undefined;
  return { input: filled({ text: asText(c.text), account_ids: list(c.account_ids).map(asText), post_type: c.post_type, media, mode: c.publish, scheduled_at, first_comment: c.first_comment, idempotency_key: onceKey }) };
}

const cityOf = (city: unknown): Record<string, unknown> => {
  const { key, name, region } = city as Record<string, unknown>;
  return filled({ key: asText(key), name: asText(name), region });
};

function boostArgs(c: Settings, onceKey: string, workflowId: string): Record<string, unknown> {
  const budget = Math.floor(Number(c.budget));
  const days = Number(c.days);
  return {
    input: filled({
      request_id: onceKey,
      account_id: c.account_id,
      media_id: c.media_id,
      goal: c.goal,
      link_url: c.link_url,
      daily_budget: Math.ceil(budget / days),
      total_budget: budget,
      budget_key: `workflow:${workflowId}`,
      budget_limit: Math.floor(Number(c.budget_limit)),
      days,
      cities: list(c.cities)
        .filter((city) => typeof city === 'object')
        .map(cityOf),
      age_min: Number(c.age_min),
      age_max: Number(c.age_max),
    }),
  };
}

/** What the tool is called with. `onceKey` is this step of this run, so a step done again never posts or boosts twice. */
export function actionArgs(kind: string, config: Settings, onceKey: string, workflowId: string): Record<string, unknown> {
  switch (kind) {
    case 'whatsapp_send':
      return whatsappArgs(config);
    case 'social_post':
      return postArgs(config, onceKey);
    case 'social_reply':
      return { id: asText(config.target_id), text: asText(config.text) };
    case 'boost_create':
      return boostArgs(config, onceKey, workflowId);
    default:
      return { id: asText(config.boost_id) };
  }
}

/** A reference may stand for the whole list, so its length is only known when it runs. */
function wrongChoices(choices: unknown): boolean {
  const rows = list(choices).map(asText);
  if (rows.some((row) => row.includes('{{'))) return false;
  return rows.length < 2 || rows.length > 12;
}

const needsUrl = (c: Settings) => c.content !== 'TEXT' && c.content !== 'POLL' && isEmpty(c.url);

/** Settings that are only needed beside another one: the field, and what is missing. */
export function actionProblems(kind: string, c: Settings): { field: string; message: string }[] {
  const found: { field: string; message: string }[] = [];
  const need = (missing: boolean, field: string, message: string) => {
    if (missing) found.push({ field, message });
  };
  if (kind === 'whatsapp_send') {
    need(needsUrl(c), 'url', 'Give the link of the file to send.');
    need(c.content === 'POLL' && wrongChoices(c.choices), 'choices', 'A poll needs 2 to 12 answers.');
  }
  if (kind === 'social_post') {
    need(c.publish === 'SCHEDULE' && isEmpty(c.scheduled_at), 'scheduled_at', 'Say when it goes out.');
    need(c.post_type !== 'FEED' && isEmpty(c.url), 'url', 'A reel or a story needs a picture or a video.');
  }
  if (kind === 'boost_create') {
    need(c.goal === 'TRAFFIC' && isEmpty(c.link_url), 'link_url', 'A boost for visits needs a link.');
    need(Number(c.budget) > Number(c.budget_limit), 'budget', 'One boost cannot spend more than the limit of the workflow.');
    need(Number(c.age_min) > Number(c.age_max), 'age_max', 'The oldest age must not be below the youngest.');
  }
  return found;
}
