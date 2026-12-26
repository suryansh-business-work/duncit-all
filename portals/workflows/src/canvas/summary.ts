import { asText } from './text';
import { optionsOf, type StepData } from './graph';

/** What a card says about its step: at most three short lines from its settings. */

const MAX = 60;

const short = (value: unknown): string => {
  const text = asText(value).replaceAll(/\s+/g, ' ').trim();
  return text.length > MAX ? `${text.slice(0, MAX)}…` : text;
};

const FIELDS: Readonly<Record<string, readonly string[]>> = {
  tool: ['tool'],
  intel_search: ['query'],
  whatsapp_send: ['content', 'text'],
  social_post: ['post_type', 'publish', 'text'],
  social_reply: ['reply_on', 'text'],
  boost_create: ['goal', 'budget'],
  boost_switch: ['action'],
  ai_compose: ['prompt'],
  ai_agent: ['goal'],
  loop: ['items'],
  delay: ['until'],
  set_variable: ['name', 'value'],
  transform: ['operation', 'source'],
  http_request: ['method', 'url'],
  approval: ['title'],
  notify: ['title'],
  end: ['message'],
  note: ['text'],
};

export function summaryLines(data: Pick<StepData, 'kind' | 'config'>): string[] {
  const { kind, config } = data;
  if (kind === 'ai_decision' || kind === 'switch') {
    return optionsOf(config.options)
      .slice(0, 3)
      .map((option) => short(option.label || option.key));
  }
  if (kind === 'condition' || kind === 'assert') {
    const rules = Array.isArray(config.rules) ? (config.rules as Record<string, unknown>[]) : [];
    return rules.slice(0, 2).map((rule) => short(`${asText(rule.left)} ${asText(rule.operator)} ${asText(rule.right)}`));
  }
  if (kind === 'start') return config.starts_on && config.starts_on !== 'HAND' ? [short(asText(config.starts_on).replaceAll('_', ' ').toLowerCase())] : [];
  if (kind === 'delay' && config.mode !== 'UNTIL') return [short(`${asText(config.amount)} ${asText(config.unit).toLowerCase()}`)];
  return (FIELDS[kind] ?? []).map((field) => short(config[field])).filter(Boolean);
}
