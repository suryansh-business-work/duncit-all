import { evaluateCondition } from '@modules/ai/automation/automation.vars';
import { appDateTime } from '@utils/app-time';
import type { RuleRow } from './graph.types';

/**
 * {{references}}: how a step reads the inputs and what earlier steps answered.
 *
 *   {{input.city}}  {{steps.find.items.0.name}}  {{vars.total}}  {{item.email}}
 *   {{steps.find.items | count}}   {{steps.find | json}}   {{input.city | default:Lucknow}}
 *
 * A value that is exactly one reference keeps its type (a list stays a list);
 * a reference inside a sentence becomes text. No expression is ever evaluated.
 */

const TOKEN_RE = /\{\{([^{}]{1,300})\}\}/g;
const WHOLE_RE = /^\s*\{\{([^{}]{1,300})\}\}\s*$/;

export type Vars = Record<string, unknown>;

/** Read `a.b.0.c`; anything missing on the way, or not its own, is undefined. */
export function readPath(source: unknown, path: string): unknown {
  let current: unknown = source;
  for (const part of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    if (!Object.hasOwn(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === 'object' && Object.keys(value).length === 0;
}

/** Nothing came back: empty, or a page of a table with no rows. */
export function isEmptyResult(value: unknown): boolean {
  return isEmpty(value) || (typeof value === 'object' && value !== null && (value as { total?: unknown }).total === 0);
}

export function asText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const lengthOf = (value: unknown): number => {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') return Object.keys(value).length;
  return asText(value).length;
};
const list = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  return isEmpty(value) ? [] : [value];
};

type Pipe = (value: unknown, arg: string) => unknown;

const PIPES: Readonly<Record<string, Pipe>> = {
  count: (value) => lengthOf(value),
  json: (value) => JSON.stringify(value ?? null),
  first: (value) => list(value)[0],
  last: (value) => list(value).at(-1),
  join: (value, arg) => list(value).map(asText).join(arg || ', '),
  default: (value, arg) => (isEmpty(value) ? arg : value),
  upper: (value) => asText(value).toUpperCase(),
  lower: (value) => asText(value).toLowerCase(),
  trim: (value) => asText(value).trim(),
  sum: (value) => list(value).reduce<number>((total, one) => total + (Number(one) || 0), 0),
  date: (value) => {
    const date = new Date(asText(value));
    return Number.isNaN(date.getTime()) ? asText(value) : appDateTime(date);
  },
};

export const PIPE_NAMES: readonly string[] = Object.keys(PIPES);

/** One reference's inside: a path, then any pipes. */
export function readToken(inside: string, vars: Vars): unknown {
  const [path, ...pipes] = inside.split('|').map((part) => part.trim());
  return pipes.reduce<unknown>((value, pipe) => {
    const at = pipe.indexOf(':');
    const name = at < 0 ? pipe : pipe.slice(0, at).trim();
    const arg = at < 0 ? '' : pipe.slice(at + 1).trim();
    return PIPES[name]?.(value, arg) ?? (name in PIPES ? undefined : value);
  }, readPath(vars, path));
}

/** A text with every reference filled in; a lone reference keeps its type. */
export function renderText(text: string, vars: Vars): unknown {
  const whole = WHOLE_RE.exec(text);
  if (whole) return readToken(whole[1], vars);
  return text.replaceAll(TOKEN_RE, (_match, inside: string) => asText(readToken(inside, vars)));
}

/** The same through lists and objects: what a step's settings become when it runs. */
export function renderValue(value: unknown, vars: Vars): unknown {
  if (typeof value === 'string') return renderText(value, vars);
  if (Array.isArray(value)) return value.map((one) => renderValue(one, vars));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, renderValue(one, vars)]));
  }
  return value;
}

export const renderString = (value: unknown, vars: Vars): string => asText(renderValue(value ?? '', vars));

/** The paths a value refers to, for the builder's checks. */
export function referencesIn(value: unknown): string[] {
  if (typeof value === 'string') return [...value.matchAll(TOKEN_RE)].map((match) => match[1].split('|')[0].trim());
  if (Array.isArray(value)) return value.flatMap(referencesIn);
  if (value && typeof value === 'object') return Object.values(value).flatMap(referencesIn);
  return [];
}

const NUMERIC: Readonly<Record<string, (left: number, right: number) => boolean>> = {
  gt: (left, right) => left > right,
  gte: (left, right) => left >= right,
  lt: (left, right) => left < right,
  lte: (left, right) => left <= right,
};

/** Numbers compare as numbers, dates as moments. */
function comparable(value: unknown): number {
  if (typeof value === 'number') return value;
  const text = asText(value).trim();
  if (text !== '' && Number.isFinite(Number(text))) return Number(text);
  return Date.parse(text);
}

export function ruleHolds(rule: RuleRow, vars: Vars): boolean {
  const left = renderValue(rule.left, vars);
  const right = renderValue(rule.right, vars);
  const compare = NUMERIC[rule.operator];
  if (compare) return compare(comparable(left), comparable(right));
  if (rule.operator === 'is_empty') return isEmpty(left);
  if (rule.operator === 'not_empty') return !isEmpty(left);
  if (rule.operator === 'is_true') return left === true || asText(left).toLowerCase() === 'true';
  if (rule.operator === 'is_false') return left === false || asText(left).toLowerCase() === 'false';
  if (rule.operator.startsWith('not_')) return !evaluateCondition(asText(left), rule.operator.slice(4), asText(right));
  return evaluateCondition(asText(left), rule.operator, asText(right));
}

export function rulesHold(rules: readonly RuleRow[], mode: unknown, vars: Vars): boolean {
  return mode === 'any' ? rules.some((rule) => ruleHolds(rule, vars)) : rules.every((rule) => ruleHolds(rule, vars));
}

export function ruleRows(value: unknown): RuleRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => ({ left: asText(row.left), operator: asText(row.operator), right: asText(row.right) }));
}
