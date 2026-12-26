import { EVENT_SOURCES, WORKFLOW_LIMITS } from '../workflow.constants';
import { ACTION_KINDS } from './actions';
import type { OptionRow } from './graph.types';

/**
 * The predefined steps, as data: what each one is, the settings it takes and
 * the exits it leaves by. The console builds its settings form from this, the
 * server validates against it, and an AI client reads it to build a workflow —
 * so the three can never disagree about what a step needs.
 *
 * Anything Duncit can do is one `tool` step: every tool of every console is
 * available to it (workflowTools).
 */

export const NODE_GROUPS = ['START', 'DUNCIT', 'SOCIAL', 'AI', 'LOGIC', 'DATA', 'PEOPLE', 'CHECKS'] as const;
export type NodeGroup = (typeof NODE_GROUPS)[number];

export const FIELD_TYPES = [
  'TEXT',
  'LONG_TEXT',
  'NUMBER',
  'BOOLEAN',
  'SELECT',
  'VALUE',
  'ARGS',
  'TOOL',
  'WORKFLOW',
  'RULES',
  'OPTIONS',
  'LIST',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FieldSpec {
  name: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  min?: number;
  max?: number;
  default?: unknown;
  /** Takes {{references}} to inputs and earlier steps. */
  template?: boolean;
  help: string;
}

export interface NodeKind {
  kind: string;
  group: NodeGroup;
  label: string;
  description: string;
  fields: readonly FieldSpec[];
  /** Runs something: it can fail, so it takes the error and retry settings. */
  executes: boolean;
  /** May finish with nothing, so it takes the "no output" setting. */
  mayBeEmpty?: boolean;
}

export const RULE_OPERATORS = ['equals', 'not_equals', 'contains', 'not_contains', 'starts_with', 'matches', 'is_empty', 'not_empty', 'gt', 'gte', 'lt', 'lte', 'is_true', 'is_false'] as const;

const ERROR_FIELDS: readonly FieldSpec[] = [
  { name: 'on_error', type: 'SELECT', options: ['stop', 'continue', 'branch'], default: 'stop', help: 'What a failure does: stop the run, carry on without a result, or leave by the error exit.' },
  { name: 'retries', type: 'NUMBER', min: 0, max: WORKFLOW_LIMITS.maxRetries, default: 0, help: 'How many more times to try after a failure.' },
  { name: 'retry_wait_seconds', type: 'NUMBER', min: 1, max: 600, default: 10, help: 'How long to wait before another try.' },
  { name: 'timeout_seconds', type: 'NUMBER', min: 5, max: 1800, default: 300, help: 'A step that takes longer fails.' },
];
const EMPTY_FIELD: FieldSpec = { name: 'on_empty', type: 'SELECT', options: ['continue', 'fail', 'branch'], default: 'continue', help: 'What no output does: carry on, fail the step, or leave by the empty exit.' };
const MODEL_FIELD: FieldSpec = { name: 'model', type: 'TEXT', help: 'A model from the Tech portal. Empty uses the workflow default.' };

export const NODE_KINDS: readonly NodeKind[] = [
  {
    kind: 'start',
    group: 'START',
    label: 'Start',
    description: 'Where every run begins: by hand, on a schedule, or by itself when a message or a comment comes in, which later steps read as {{event.text}}, {{event.author_name}}, {{event.chat_id}} and {{event.id}}.',
    executes: false,
    fields: [
      { name: 'starts_on', type: 'SELECT', options: ['HAND', ...EVENT_SOURCES], default: 'HAND', help: 'HAND: only by hand, a schedule or another workflow. The others also start it when one comes in.' },
      { name: 'accounts', type: 'LIST', default: [], help: 'Only on these accounts, by id. Empty listens on every connected one.' },
      { name: 'chats', type: 'LIST', default: [], help: 'WhatsApp: the chats to listen to, by id (…@g.us for a group). At least one.' },
      { name: 'keywords', type: 'LIST', default: [], help: 'Only when the text holds one of these words. Empty takes every one.' },
      { name: 'max_per_hour', type: 'NUMBER', min: 1, max: WORKFLOW_LIMITS.maxEventRunsPerHour, default: 20, help: 'The most runs an hour it starts this way. The rest are passed over.' },
    ],
  },
  {
    kind: 'tool',
    group: 'DUNCIT',
    label: 'Duncit action',
    description: 'Runs any Duncit tool of any console, as the person the workflow runs for. Read a tool and its arguments with workflowTool.',
    executes: true,
    mayBeEmpty: true,
    fields: [
      { name: 'tool', type: 'TOOL', required: true, help: 'The tool to run, by its name.' },
      { name: 'args', type: 'ARGS', default: {}, template: true, help: 'The tool arguments. Values may hold {{references}}.' },
      { name: 'undo_tool', type: 'TOOL', help: 'The tool that takes this change back, when Duncit does not know it by itself.' },
      { name: 'undo_args', type: 'ARGS', default: {}, template: true, help: 'Its arguments. {{output.id}} is the result of this step and {{args.x}} what it was called with.' },
    ],
  },
  {
    kind: 'intel_search',
    group: 'DUNCIT',
    label: 'Ask Duncit Intel',
    description: 'Searches company knowledge indexed by Duncit Intel: files, code, Slack, Gmail, competitors and database schemas.',
    executes: true,
    mayBeEmpty: true,
    fields: [
      { name: 'query', type: 'LONG_TEXT', required: true, template: true, help: 'What to look for.' },
      { name: 'sources', type: 'LIST', default: [], help: 'MEDIA, COMPETITORS, GITHUB, SLACK, GMAIL or MONGODB. Empty searches all.' },
      { name: 'top_k', type: 'NUMBER', min: 1, max: 12, default: 6, help: 'How many passages to bring back.' },
    ],
  },
  {
    kind: 'subflow',
    group: 'DUNCIT',
    label: 'Run a workflow',
    description: 'Runs another workflow and waits for its output, so a small job is built once and used in bigger ones.',
    executes: true,
    mayBeEmpty: true,
    fields: [
      { name: 'workflow_id', type: 'WORKFLOW', required: true, help: 'The workflow to run.' },
      { name: 'inputs', type: 'ARGS', default: {}, template: true, help: 'Its inputs.' },
    ],
  },
  ...ACTION_KINDS,
  {
    kind: 'ai_compose',
    group: 'AI',
    label: 'AI writes',
    description: 'Asks AI for a text or for data in a shape you name.',
    executes: true,
    mayBeEmpty: true,
    fields: [
      { name: 'prompt', type: 'LONG_TEXT', required: true, template: true, help: 'What to write.' },
      { name: 'instructions', type: 'LONG_TEXT', template: true, help: 'Standing rules: tone, length, what to avoid.' },
      { name: 'format', type: 'SELECT', options: ['TEXT', 'JSON'], default: 'TEXT', help: 'TEXT answers words, JSON answers data later steps can read.' },
      { name: 'shape', type: 'LONG_TEXT', help: 'For JSON: the shape to answer in.' },
      MODEL_FIELD,
    ],
  },
  {
    kind: 'ai_decision',
    group: 'AI',
    label: 'AI decides',
    description: 'Picks one of your options with its reason, how sure it is and what it learned from decisions you corrected. Every decision is logged.',
    executes: true,
    fields: [
      { name: 'question', type: 'LONG_TEXT', required: true, template: true, help: 'What must be decided.' },
      { name: 'context', type: 'LONG_TEXT', template: true, help: 'What it should know. Reference earlier steps.' },
      { name: 'options', type: 'OPTIONS', required: true, help: 'The choices. Each one is an exit; say when to pick it.' },
      { name: 'min_confidence', type: 'NUMBER', min: 0, max: 1, default: 0.6, help: 'Below this it is not sure.' },
      { name: 'when_unsure', type: 'SELECT', options: ['ask', 'first', 'fail'], default: 'ask', help: 'Not sure: ask a person, take the first option, or fail.' },
      MODEL_FIELD,
    ],
  },
  {
    kind: 'ai_agent',
    group: 'AI',
    label: 'AI agent',
    description: 'Reaches a goal by itself: finds the Duncit tools it needs, decides what to do next and reports. Its changes follow the approval rules.',
    executes: true,
    mayBeEmpty: true,
    fields: [
      { name: 'goal', type: 'LONG_TEXT', required: true, template: true, help: 'What it must reach, and how to know it is done.' },
      { name: 'context', type: 'LONG_TEXT', template: true, help: 'What it should know first.' },
      { name: 'allow_changes', type: 'BOOLEAN', default: false, help: 'Off: it only reads. On: it may change data, following the approval rules.' },
      { name: 'categories', type: 'LIST', default: [], help: 'Tool categories it may use (marketing, crm …). Empty allows every one.' },
      { name: 'tools', type: 'LIST', default: [], help: 'Exact tools it may use. Empty allows every tool of the categories.' },
      { name: 'max_steps', type: 'NUMBER', min: 1, max: WORKFLOW_LIMITS.maxAgentSteps, default: 10, help: 'The most rounds it may take.' },
      { name: 'shape', type: 'LONG_TEXT', help: 'The shape of its final answer, when later steps read it.' },
      MODEL_FIELD,
    ],
  },
  {
    kind: 'condition',
    group: 'LOGIC',
    label: 'Condition',
    description: 'Compares values and leaves by yes or no.',
    executes: false,
    fields: [
      { name: 'mode', type: 'SELECT', options: ['all', 'any'], default: 'all', help: 'Every rule must hold, or any one of them.' },
      { name: 'rules', type: 'RULES', required: true, template: true, help: 'The rules.' },
    ],
  },
  {
    kind: 'switch',
    group: 'LOGIC',
    label: 'Switch',
    description: 'Leaves by the case whose value matches, or by other.',
    executes: false,
    fields: [
      { name: 'value', type: 'VALUE', required: true, template: true, help: 'The value to match.' },
      { name: 'options', type: 'OPTIONS', required: true, help: 'The cases: each one is an exit, its value is what must match.' },
    ],
  },
  {
    kind: 'loop',
    group: 'LOGIC',
    label: 'For each',
    description: 'Runs the steps on its "each" exit once per item, one after another. {{item}} is the current one and {{index}} its number.',
    executes: false,
    fields: [
      { name: 'items', type: 'VALUE', required: true, template: true, help: 'A list, usually from an earlier step: {{steps.find.items}}.' },
      { name: 'max_items', type: 'NUMBER', min: 1, max: WORKFLOW_LIMITS.maxLoopItems, default: 25, help: 'The most items it goes through.' },
      { name: 'stop_on_error', type: 'BOOLEAN', default: true, help: 'A failed item stops the loop. Off: the next item runs.' },
      { name: 'collect', type: 'VALUE', template: true, help: 'What to keep of each item. Empty keeps the last step’s result.' },
    ],
  },
  {
    kind: 'merge',
    group: 'LOGIC',
    label: 'Merge',
    description: 'Brings branches back together.',
    executes: false,
    fields: [{ name: 'wait', type: 'SELECT', options: ['all', 'any'], default: 'all', help: 'Wait for every branch that runs, or go on with the first.' }],
  },
  {
    kind: 'delay',
    group: 'LOGIC',
    label: 'Wait',
    description: 'Waits for a time, or until a moment, then carries on.',
    executes: false,
    fields: [
      { name: 'mode', type: 'SELECT', options: ['FOR', 'UNTIL'], default: 'FOR', help: 'For a while, or until a moment.' },
      { name: 'amount', type: 'NUMBER', min: 1, max: 1000, default: 1, help: 'For: how long.' },
      { name: 'unit', type: 'SELECT', options: ['MINUTES', 'HOURS', 'DAYS'], default: 'HOURS', help: 'For: the unit.' },
      { name: 'until', type: 'VALUE', template: true, help: 'Until: an ISO date and time.' },
    ],
  },
  {
    kind: 'set_variable',
    group: 'DATA',
    label: 'Set a value',
    description: 'Keeps a value for later steps, read as {{vars.name}}.',
    executes: false,
    fields: [
      { name: 'name', type: 'TEXT', required: true, help: 'Letters, numbers and _.' },
      { name: 'value', type: 'VALUE', required: true, template: true, help: 'The value.' },
    ],
  },
  {
    kind: 'transform',
    group: 'DATA',
    label: 'Change data',
    description: 'Filters, sorts, cuts, counts or reshapes data without AI.',
    executes: false,
    mayBeEmpty: true,
    fields: [
      { name: 'operation', type: 'SELECT', options: ['PICK', 'FILTER', 'SORT', 'LIMIT', 'COUNT', 'UNIQUE', 'MAP', 'TEXT'], default: 'PICK', required: true, help: 'What to do with it.' },
      { name: 'source', type: 'VALUE', required: true, template: true, help: 'The data to work on.' },
      { name: 'path', type: 'TEXT', help: 'PICK, SORT, UNIQUE and MAP: the field, for example contact.email.' },
      { name: 'rules', type: 'RULES', template: true, help: 'FILTER: the rules an item must meet. {{item}} is the item.' },
      { name: 'direction', type: 'SELECT', options: ['asc', 'desc'], default: 'asc', help: 'SORT: smallest or largest first.' },
      { name: 'limit', type: 'NUMBER', min: 1, max: 1000, default: 10, help: 'LIMIT: how many to keep.' },
      { name: 'text', type: 'LONG_TEXT', template: true, help: 'TEXT: the text. {{data}} is the source.' },
    ],
  },
  {
    kind: 'http_request',
    group: 'DATA',
    label: 'Web request',
    description: 'Calls a public https address outside Duncit.',
    executes: true,
    mayBeEmpty: true,
    fields: [
      { name: 'method', type: 'SELECT', options: ['GET', 'POST', 'PUT', 'PATCH'], default: 'GET', help: 'GET reads; the others count as a change that leaves Duncit.' },
      { name: 'url', type: 'VALUE', required: true, template: true, help: 'An https address. Private hosts are refused.' },
      { name: 'body', type: 'LONG_TEXT', template: true, help: 'What to send, as JSON.' },
    ],
  },
  {
    kind: 'approval',
    group: 'PEOPLE',
    label: 'Ask a person',
    description: 'Stops and asks a person to approve or reject before anything else happens.',
    executes: false,
    fields: [
      { name: 'title', type: 'VALUE', required: true, template: true, help: 'What is being approved.' },
      { name: 'message', type: 'LONG_TEXT', template: true, help: 'What the person should look at.' },
      { name: 'expires_hours', type: 'NUMBER', min: 1, max: 720, default: 72, help: 'After this it expires.' },
    ],
  },
  {
    kind: 'notify',
    group: 'PEOPLE',
    label: 'Tell the team',
    description: 'Sends a Duncit notification or an email to staff.',
    executes: true,
    fields: [
      { name: 'channel', type: 'SELECT', options: ['IN_APP', 'EMAIL', 'BOTH'], default: 'IN_APP', help: 'How to tell them.' },
      { name: 'to', type: 'LIST', default: [], help: 'Staff email addresses. Empty tells the workflow owner.' },
      { name: 'title', type: 'VALUE', required: true, template: true, help: 'The title.' },
      { name: 'body', type: 'LONG_TEXT', required: true, template: true, help: 'The message.' },
    ],
  },
  {
    kind: 'assert',
    group: 'CHECKS',
    label: 'Check',
    description: 'An audit or test: the rules must hold. Leaves by pass or fail, or fails the run.',
    executes: false,
    fields: [
      { name: 'mode', type: 'SELECT', options: ['all', 'any'], default: 'all', help: 'Every rule must hold, or any one of them.' },
      { name: 'rules', type: 'RULES', required: true, template: true, help: 'The rules.' },
      { name: 'message', type: 'VALUE', template: true, help: 'What to say when it does not hold.' },
      { name: 'on_fail', type: 'SELECT', options: ['branch', 'stop'], default: 'branch', help: 'Leave by the fail exit, or fail the run.' },
    ],
  },
  {
    kind: 'end',
    group: 'CHECKS',
    label: 'Finish',
    description: 'What the run answers, and whether it counts as a success.',
    executes: false,
    fields: [
      { name: 'status', type: 'SELECT', options: ['SUCCESS', 'FAILED'], default: 'SUCCESS', help: 'How the run ends.' },
      { name: 'output', type: 'VALUE', template: true, help: 'The result. Empty keeps the last step’s result.' },
      { name: 'message', type: 'VALUE', template: true, help: 'A line for the history.' },
    ],
  },
  { kind: 'note', group: 'CHECKS', label: 'Note', description: 'A note on the canvas. It never runs.', fields: [{ name: 'text', type: 'LONG_TEXT', help: 'The note.' }], executes: false },
];

const BY_KIND: ReadonlyMap<string, NodeKind> = new Map(NODE_KINDS.map((kind) => [kind.kind, kind]));

export const nodeKind = (kind: string): NodeKind | undefined => BY_KIND.get(kind);

/** Every setting of a kind, its own and the ones all steps of its sort take. */
export function fieldsOf(kind: NodeKind): readonly FieldSpec[] {
  return [...kind.fields, ...(kind.mayBeEmpty && kind.executes ? [EMPTY_FIELD] : []), ...(kind.executes ? ERROR_FIELDS : [])];
}

export function defaultConfig(kind: NodeKind): Record<string, unknown> {
  return Object.fromEntries(fieldsOf(kind).filter((field) => field.default !== undefined).map((field) => [field.name, field.default]));
}

export function optionRows(value: unknown): OptionRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => ({ key: String(row.key ?? '').trim(), label: String(row.label ?? '').trim(), when: String(row.when ?? '').trim() }));
}

const FIXED_EXITS: Readonly<Record<string, readonly string[]>> = {
  condition: ['yes', 'no'],
  loop: ['each', 'done'],
  approval: ['approved', 'rejected'],
  end: [],
  note: [],
};

function ownExits(kind: string, config: Record<string, unknown>): string[] {
  if (kind === 'ai_decision') return optionRows(config.options).map((row) => row.key).filter(Boolean);
  if (kind === 'switch') return [...optionRows(config.options).map((row) => row.key).filter(Boolean), 'other'];
  if (kind === 'assert') return config.on_fail === 'stop' ? ['pass'] : ['pass', 'fail'];
  return [...(FIXED_EXITS[kind] ?? ['next'])];
}

/** Every exit a step can leave by, given its settings. */
export function exitsOf(kind: string, config: Record<string, unknown>): string[] {
  const exits = ownExits(kind, config);
  const meta = BY_KIND.get(kind);
  if (meta?.executes && meta.mayBeEmpty && config.on_empty === 'branch') exits.push('empty');
  if (meta?.executes && config.on_error === 'branch') exits.push('error');
  return exits;
}
