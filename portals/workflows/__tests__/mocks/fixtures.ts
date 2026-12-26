import type { Approval, Dashboard, Decision, FieldSpec, FlowNode, InputField, Insights, Lesson, NodeCatalog, NodeKind, NodeStats, Run, RunRow, RunStep, Schedule, Settings, Tool, Workflow, WorkflowRow } from '../../src/lib/types';

/** What the API answers, with the `__typename` every object it sends carries. */

const typed = <T extends object>(name: string, value: T): T => ({ ...value, __typename: name }) as T;

export const field = (name: string, over: Partial<FieldSpec> = {}): FieldSpec =>
  typed('WorkflowFieldSpec', { name, type: 'TEXT', required: false, template: true, options: [], min: null, max: null, default_json: 'null', help: `${name} help`, ...over });

const kind = (name: string, group: string, exits: string[], fields: FieldSpec[]): NodeKind => typed('WorkflowNodeKind', { kind: name, group, label: name, description: `${name} does`, exits, fields });

const ON_ERROR = field('on_error', { type: 'SELECT', options: ['stop', 'continue', 'branch'], default_json: '"stop"' });
const ON_EMPTY = field('on_empty', { type: 'SELECT', options: ['continue', 'branch'], default_json: '"continue"' });
const RETRIES = field('retries', { type: 'NUMBER', min: 0, max: 5, default_json: '0' });
const RETRY_WAIT = field('retry_wait_seconds', { type: 'NUMBER', min: 1, max: 600, default_json: '10' });

export const catalog: NodeCatalog = typed('WorkflowNodeCatalog', {
  kinds: [
    kind('start', 'START', ['next'], [
      field('starts_on', { type: 'SELECT', options: ['HAND', 'WHATSAPP_MESSAGE', 'SOCIAL_COMMENT', 'SOCIAL_DM'], default_json: '"HAND"' }),
      field('accounts', { type: 'LIST', default_json: '[]' }),
      field('chats', { type: 'LIST', default_json: '[]' }),
      field('keywords', { type: 'LIST', default_json: '[]' }),
      field('max_per_hour', { type: 'NUMBER', min: 1, max: 60, default_json: '20' }),
    ]),
    kind('whatsapp_send', 'SOCIAL', ['next'], [
      field('to', { type: 'VALUE', required: true }),
      field('content', { type: 'SELECT', options: ['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT', 'POLL'], default_json: '"TEXT"' }),
      field('url', { type: 'VALUE' }),
      field('choices', { type: 'LIST', default_json: '[]' }),
      field('many_answers', { type: 'BOOLEAN', default_json: 'false' }),
    ]),
    kind('social_post', 'SOCIAL', ['next'], [field('publish', { type: 'SELECT', options: ['DRAFT', 'SCHEDULE', 'NOW'], default_json: '"DRAFT"' }), field('scheduled_at', { type: 'VALUE' })]),
    kind('boost_create', 'SOCIAL', ['next'], [field('goal', { type: 'SELECT', options: ['REACH', 'TRAFFIC'], default_json: '"REACH"' }), field('link_url', { type: 'VALUE' })]),
    kind('boost_switch', 'SOCIAL', ['next'], [field('action', { type: 'SELECT', options: ['START', 'PAUSE'], default_json: '"PAUSE"' })]),
    kind('tool', 'DUNCIT', ['next'], [field('tool', { type: 'TOOL', required: true }), field('args', { type: 'ARGS', default_json: '{}' }), ON_ERROR, ON_EMPTY, RETRIES, RETRY_WAIT]),
    kind('subflow', 'DUNCIT', ['next'], [field('workflow_id', { type: 'WORKFLOW', required: true }), field('wait', { type: 'BOOLEAN', default_json: 'true' })]),
    kind('ai_compose', 'AI', ['next'], [field('prompt', { type: 'LONG_TEXT', required: true }), field('format', { type: 'SELECT', options: ['TEXT', 'JSON'], default_json: '"TEXT"' }), field('shape', { type: 'LONG_TEXT' }), field('model')]),
    kind('ai_decision', 'AI', [], [field('question', { type: 'LONG_TEXT', required: true }), field('options', { type: 'OPTIONS', required: true, default_json: '[{"key":"go","label":"Go on","when":"It is fine"}]' }), field('min_confidence', { type: 'NUMBER', min: 0, max: 1 })]),
    kind('condition', 'LOGIC', ['yes', 'no'], [field('rules', { type: 'RULES', required: true, default_json: '[]' })]),
    kind('delay', 'LOGIC', ['next'], [field('mode', { type: 'SELECT', options: ['FOR', 'UNTIL'], default_json: '"FOR"' }), field('amount', { type: 'NUMBER', min: 1 }), field('unit', { type: 'SELECT', options: ['MINUTES', 'HOURS'], default_json: '"MINUTES"' }), field('until')]),
    kind('loop', 'LOGIC', ['each', 'done'], [field('items', { type: 'VALUE', required: true })]),
    kind('approval', 'PEOPLE', ['approved', 'rejected'], [field('title', { required: true }), field('options', { type: 'OPTIONS' })]),
    kind('notify', 'PEOPLE', ['next'], [field('to', { type: 'LIST' }), field('message', { type: 'LONG_TEXT' })]),
    kind('http_request', 'DATA', ['next'], [field('method', { type: 'SELECT', options: ['GET', 'POST'], default_json: '"GET"' }), field('url'), field('body', { type: 'LONG_TEXT' }), ON_ERROR]),
    kind('assert', 'CHECKS', ['pass', 'fail'], [field('rules', { type: 'RULES' }), field('on_fail', { type: 'SELECT', options: ['stop', 'branch'] })]),
    kind('end', 'CHECKS', [], [field('message')]),
    kind('note', 'CHECKS', [], [field('text')]),
  ],
  rule_operators: ['equals', 'contains', 'is_empty'],
  pipes: ['json'],
});

export const flowNode = (id: string, nodeKind: string, over: Partial<FlowNode> = {}): FlowNode =>
  typed('WorkflowNode', { id, kind: nodeKind, title: '', notes: '', config_json: '{}', x: 0, y: 0, exits: ['next'], tool: '', ...over });

export const NODES: FlowNode[] = [
  flowNode('start', 'start'),
  flowNode('plan', 'ai_compose', { title: 'Write the plan', config_json: '{"prompt":"Plan 7 posts","format":"TEXT"}', x: 340 }),
  flowNode('pick', 'ai_decision', { title: 'Good enough?', config_json: '{"question":"Is it good?","options":[{"key":"go","label":"Go on","when":""},{"key":"again","label":"","when":""}]}', exits: ['go', 'again'], x: 680 }),
  flowNode('save', 'tool', { title: 'Save drafts', config_json: '{"tool":"marketing_create_social_post","args":{"title":"x"}}', tool: 'marketing_create_social_post', x: 1020 }),
];

const edge = (source: string, handle: string, target: string) => typed('WorkflowEdge', { id: `${source}:${handle}:${target}`, source, source_handle: handle, target });
export const EDGES = [edge('start', 'next', 'plan'), edge('plan', 'next', 'pick'), edge('pick', 'go', 'save')];

export const input = (over: Partial<InputField> = {}): InputField => typed('WorkflowInputField', { key: 'city', label: 'City', type: 'TEXT', required: false, default_value: 'Lucknow', help: '', options: [], ...over });

export const workflow = (over: Partial<Workflow> = {}): Workflow =>
  typed('Workflow', {
    id: 'w1',
    name: 'Weekly social plan',
    description: 'Seven posts a week',
    tags: ['social'],
    status: 'DRAFT',
    source: 'PORTAL',
    version: 3,
    nodes: NODES,
    edges: EDGES,
    inputs: [input()],
    issues: [],
    approval_mode: 'RISKY',
    concurrency: 'SKIP',
    max_minutes: 30,
    notify_on_failure: true,
    trusted_steps: [],
    owner_name: 'Asha Rao',
    run_count: 4,
    ...over,
  });

export const workflowRow = (over: Partial<WorkflowRow> = {}): WorkflowRow =>
  typed('WorkflowRow', {
    id: 'w1',
    name: 'Weekly social plan',
    description: '',
    tags: [],
    status: 'ACTIVE',
    source: 'AI',
    approval_mode: 'RISKY',
    owner_name: 'Asha Rao',
    run_count: 12,
    no_output_count: 1,
    success_rate: 0.75,
    average_ms: 65_000,
    rating: 4.5,
    rating_count: 2,
    effectiveness: 82.4,
    last_run_at: '2026-11-30T04:30:00.000Z',
    last_status: 'SUCCEEDED',
    next_run_at: null,
    updated_at: '2026-11-29T04:30:00.000Z',
    ...over,
  });

export const step = (over: Partial<RunStep> = {}): RunStep =>
  typed('WorkflowRunStep', {
    id: 'st-plan',
    key: 'plan',
    node_id: 'plan',
    kind: 'ai_compose',
    title: 'Write the plan',
    parent_key: '',
    status: 'SUCCEEDED',
    attempts: 1,
    exit: 'next',
    input_json: '{"prompt":"Plan 7 posts"}',
    output_json: '{"text":"Monday: yoga"}',
    output_cut: false,
    no_output: false,
    error_code: '',
    error_message: '',
    tool: '',
    risk: '',
    reason: '',
    changed: false,
    simulated: false,
    tokens_used: 120,
    child_run_id: '',
    revert: null,
    started_at: '2026-12-01T09:00:01.000Z',
    finished_at: '2026-12-01T09:00:05.000Z',
    duration_ms: 4000,
    ...over,
  });

export const STEPS: RunStep[] = [
  step({ id: 'st-start', key: 'start', node_id: 'start', kind: 'start', title: '', input_json: '{}', output_json: 'null', tokens_used: 0, started_at: '2026-12-01T09:00:00.000Z', finished_at: '2026-12-01T09:00:01.000Z', duration_ms: 1000 }),
  step(),
  step({ id: 'st-pick', key: 'pick', node_id: 'pick', kind: 'ai_decision', title: 'Good enough?', exit: 'go', output_json: '{"choice":"go"}', started_at: '2026-12-01T09:00:05.000Z', finished_at: '2026-12-01T09:00:07.000Z', duration_ms: 2000 }),
];

export const runRow = (over: Partial<RunRow> = {}): RunRow =>
  typed('WorkflowRunRow', {
    id: 'r1',
    workflow_id: 'w1',
    workflow_name: 'Weekly social plan',
    status: 'SUCCEEDED',
    mode: 'LIVE',
    trigger: 'MANUAL',
    started_by_name: 'Asha Rao',
    message: '',
    error_message: '',
    no_output: false,
    wait_kind: '',
    resume_at: null,
    control: 'NONE',
    active_ms: 7000,
    tokens_used: 240,
    tool_calls: 1,
    changes: 0,
    revert_status: 'NONE',
    created_at: '2026-12-01T09:00:00.000Z',
    finished_at: '2026-12-01T09:00:07.000Z',
    ...over,
  });

export const run = (over: Partial<Run> = {}): Run =>
  typed('WorkflowRun', {
    ...runRow(),
    version: 3,
    nodes: NODES,
    edges: EDGES,
    run_as_name: 'Asha Rao',
    parent_run_id: '',
    inputs_json: '{"city":"Lucknow"}',
    output_json: '{"saved":7}',
    output_cut: false,
    error_code: '',
    error_node_id: '',
    reverted_by_name: '',
    steps: STEPS,
    my_rating: null,
    ...over,
  } as Run);

export const stats = (over: Partial<NodeStats> = {}): NodeStats =>
  typed('WorkflowNodeStats', { node_id: 'plan', executions: 9, succeeded: 7, failed: 1, waiting: 0, no_output: 1, changes: 0, tokens_used: 900, success_rate: 0.78, average_ms: 4200, max_ms: 9000, last_at: '2026-11-30T04:30:00.000Z', last_status: 'FAILED', last_error: 'The model did not answer', ...over });

export const tool = (over: Partial<Tool> = {}): Tool =>
  typed('WorkflowTool', { name: 'marketing_create_social_post', title: 'Create a post', category: 'marketing', risk: 'WRITE', summary: 'Plans one post', risky: false, always_asks: false, parameters_json: '{"type":"object","properties":{"title":{"type":"string"}},"required":["title"]}', ...over });

export const schedule = (over: Partial<Schedule> = {}): Schedule =>
  typed('WorkflowSchedule', {
    id: 's1',
    workflow_id: 'w1',
    workflow_name: 'Weekly social plan',
    workflow_status: 'ACTIVE',
    name: 'Monday plan',
    cron: '30 9 * * 1',
    timezone: 'Asia/Kolkata',
    enabled: true,
    inputs_json: '{}',
    starts_at: null,
    ends_at: null,
    max_runs: 0,
    run_count: 6,
    next_run_at: '2026-12-07T04:00:00.000Z',
    last_run_at: '2026-11-30T04:00:00.000Z',
    last_run_id: 'r1',
    last_note: '',
    ...over,
  });

export const approval = (over: Partial<Approval> = {}): Approval =>
  typed('WorkflowApproval', {
    id: 'a1',
    run_id: 'r1',
    workflow_id: 'w1',
    workflow_name: 'Weekly social plan',
    kind: 'CHANGE',
    title: 'Save 7 drafts?',
    message: 'Seven posts for next week',
    tool: 'marketing_create_social_post',
    risk: 'WRITE',
    args_json: '{"title":"Yoga"}',
    options: [],
    choice: '',
    status: 'PENDING',
    expires_at: '2026-12-04T09:00:00.000Z',
    decided_by_name: '',
    decided_at: null,
    note: '',
    created_at: '2026-12-01T09:00:00.000Z',
    ...over,
  });

export const decision = (over: Partial<Decision> = {}): Decision =>
  typed('WorkflowDecision', {
    id: 'd1',
    run_id: 'r1',
    workflow_id: 'w1',
    workflow_name: 'Weekly social plan',
    node_id: 'pick',
    kind: 'DECISION',
    question: 'Is the plan good enough?',
    options: ['go', 'again'],
    choice: 'go',
    choice_label: 'Go on',
    reasoning: 'Seven posts, no repeats',
    confidence: 0.9,
    made_by: 'AI',
    model: 'gpt-test',
    mode: 'LIVE',
    verdict: 'PENDING',
    better_choice: '',
    lesson: '',
    reviewed_by_name: '',
    created_at: '2026-12-01T09:00:07.000Z',
    ...over,
  });

export const lesson = (over: Partial<Lesson> = {}): Lesson =>
  typed('WorkflowLesson', { id: 'l1', workflow_id: 'w1', workflow_name: 'Weekly social plan', node_id: 'pick', text: 'Never post on Sundays', active: true, used_count: 3, created_by_name: 'Asha Rao', updated_at: '2026-11-30T04:30:00.000Z', ...over });

export const settings = (over: Partial<Settings> = {}): Settings =>
  typed('WorkflowSettings', {
    paused: false,
    paused_by_name: '',
    paused_at: null,
    default_model: '',
    allow_agents: true,
    max_parallel_runs: 4,
    max_runs_per_day: 500,
    approval_hours: 72,
    retention_days: 180,
    notify_approvals_email: true,
    always_ask_categories: ['finance'],
    blocked_tools: [],
    ...over,
  });

const totals = (over = {}) => typed('WorkflowTotals', { runs: 20, succeeded: 15, failed: 4, stopped: 1, no_output: 2, tokens_used: 5000, changes: 9, tool_calls: 40, success_rate: 0.75, average_ms: 65_000, ...over });
const decisions = (over = {}) => typed('WorkflowDecisionTotals', { total: 10, correct: 6, wrong: 2, pending: 2, accuracy: 0.75, ...over });
const day = (date: string, over = {}) => typed('WorkflowDay', { date, runs: 3, succeeded: 2, failed: 1, stopped: 0, no_output: 0, average_ms: 4200, ...over });
const cause = { __typename: 'WorkflowFailureCause', code: 'TOOL_FAILED', count: 4, message: 'The post was refused' };

export const dashboard = (over: Partial<Dashboard> = {}): Dashboard =>
  typed('WorkflowDashboard', {
    totals: totals(),
    decisions: decisions(),
    workflows_total: 8,
    workflows_active: 5,
    schedules_active: 3,
    approvals_waiting: 2,
    by_day: [day('2026-12-01')],
    top_workflows: [{ __typename: 'WorkflowTop', workflow_id: 'w1', name: 'Weekly social plan', runs: 12, failed: 1, no_output: 0, success_rate: 0.92 }],
    failure_causes: [cause],
    waiting: [approval()],
    running: [runRow({ id: 'r9', status: 'RUNNING', active_ms: 61_000 })],
    upcoming: [schedule()],
    paused: false,
    ...over,
  } as Dashboard);

export const insights = (over: Partial<Insights> = {}): Insights =>
  typed('WorkflowInsights', {
    totals: totals(),
    score: 82.4,
    parts: typed('WorkflowScoreParts', { success_rate: 0.75, useful_rate: 0.9, rating: null, decision_accuracy: 0.75 }),
    rating: 4.5,
    rating_count: 1,
    decisions: decisions(),
    approvals_approved: 5,
    approvals_rejected: 1,
    by_day: [],
    failure_causes: [cause],
    ratings: [{ __typename: 'WorkflowRating', id: 'rt1', user_name: 'Ravi', stars: 4, comment: 'Good', created_at: '2026-11-30T04:30:00.000Z' }],
    ...over,
  } as Insights);

export const improvement = (over = {}) =>
  typed('WorkflowImprovement', { id: 'im1', title: 'Check before saving', detail: 'Add a check after the plan', impact: 'HIGH', node_ids: ['plan'], status: 'NEW', created_at: '2026-11-30T04:30:00.000Z', ...over });

export const page = <T>(typename: string, rows: T[]) => typed(typename, { rows, total: rows.length, page: 1, page_size: 100 });
