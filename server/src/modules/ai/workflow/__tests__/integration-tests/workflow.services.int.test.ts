/**
 * Workflows as the console and the MCP tools see them: drawing step by step,
 * versions, trust, schedules, ratings, figures, and who may do what. Through
 * the resolvers, against a real database.
 */
import type { GraphQLContext } from '@context';
import type { AuthUser } from '@context';
import { tick } from '../../engine/dispatch';
import { workflowResolvers } from '../../graphql/workflow.resolver';
import { WorkflowModel, WorkflowVersionModel } from '../../models/workflow.model';
import { WorkflowScheduleModel } from '../../models/workflowControl.model';
import { WorkflowRunModel } from '../../models/workflowRun.model';
import { arrows, go, manager, step, work, workflowOf } from './workflow.testkit';

const mockRunTool = jest.fn();

jest.mock('@microservices/mcp/execute/pipeline', () => ({ runToolCall: (...args: unknown[]) => mockRunTool(...args) }));
jest.mock('@microservices/mcp/catalog/catalog', () => ({ getCatalog: () => jest.requireActual('./workflow.testkit').fakeCatalog() }));
jest.mock('@microservices/mcp/catalog/visibility', () => ({ refusalFor: () => null, REFUSAL_MESSAGES: {} }));
jest.mock('@microservices/mcp/settings/settings.service', () => ({ mcpSettingsService: { get: async () => ({}) } }));
jest.mock('@modules/ai/askDuncit/mcp/askDuncit.session', () => ({ askDuncitApollo: () => ({}) }));
jest.mock('@config/queue', () => ({ enqueue: async () => true, startWorker: jest.fn() }));
jest.mock('../../services/notify', () => ({ notifyApproval: jest.fn(), notifyFailure: jest.fn(), notifyInApp: async () => true, emailPeople: async () => 1, workflowUrl: (path: string) => path }));

jest.setTimeout(60_000);

beforeEach(() => {
  mockRunTool.mockReset().mockResolvedValue({ outcome: { ok: true, data: { rows: [1], total: 1 } } });
});

const ctxOf = (user: AuthUser | null, overMcp = false) => ({ user, ...(overMcp ? { client: { surface: 'API', app: 'mcp-tools' } } : {}) }) as unknown as GraphQLContext;

type Resolver = (parent: unknown, args: never, ctx: GraphQLContext) => unknown;
/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- the answers are read field by field */
const call = async (kind: 'Query' | 'Mutation', name: string, args: object, ctx: GraphQLContext): Promise<any> => (workflowResolvers[kind] as Record<string, Resolver>)[name](null, args as never, ctx);

describe('who may do what', () => {
  it('refuses everything without the role', async () => {
    const outsider = ctxOf(await manager(['SUPPORT_MANAGER']));
    for (const kind of ['Query', 'Mutation'] as const) {
      for (const name of Object.keys(workflowResolvers[kind])) {
        expect(() => (workflowResolvers[kind] as Record<string, Resolver>)[name](null, {} as never, outsider)).toThrow('Access Denied');
      }
    }
    expect(() => workflowResolvers.Query.workflowsTable(null, {}, ctxOf(null))).toThrow('Not authenticated');
  });

  it('leaves what gives a run more freedom to a person, never to an AI client', async () => {
    const agent = ctxOf(await manager(['SUPER_ADMIN']), true);
    for (const name of ['decideWorkflowApproval', 'trustWorkflowStep', 'updateWorkflowSafety']) {
      expect(() => (workflowResolvers.Mutation as unknown as Record<string, Resolver>)[name](null, { id: 'x', input: {} } as never, agent)).toThrow('Only a person');
    }
    await expect(call('Mutation', 'createWorkflow', { input: { name: 'Sneaky', approval_mode: 'TRUSTED' } }, agent)).rejects.toThrow('Only a person');
    const made = await call('Mutation', 'createWorkflow', { input: { name: 'Honest' } }, agent);
    expect(made).toMatchObject({ source: 'MCP', status: 'DRAFT', approval_mode: 'RISKY' });
    await expect(call('Mutation', 'updateWorkflow', { id: made.id, input: { name: 'Honest', approval_mode: 'TRUSTED' } }, agent)).rejects.toThrow('Only a person');
  });
});

describe('drawing a workflow step by step', () => {
  it('adds, connects, changes and removes steps, each a version, with what is wrong said', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const { id } = await call('Mutation', 'createWorkflow', { input: { name: 'Step by step', description: 'x', tags: ['a'] } }, ctx);
    let out = await call('Mutation', 'addWorkflowNode', { workflow_id: id, input: { kind: 'tool', title: 'Read', config_json: '{"tool":"read_rows"}', after_node_id: 'start' } }, ctx);
    expect(out.nodes.map((node: { id: string }) => node.id)).toEqual(['start', 'tool']);
    expect(out.edges).toMatchObject([{ source: 'start', source_handle: 'next', target: 'tool' }]);
    out = await call('Mutation', 'addWorkflowNode', { workflow_id: id, input: { kind: 'tool', after_node_id: 'tool' } }, ctx);
    expect(out.nodes.at(-1)).toMatchObject({ id: 'tool_2', x: out.nodes[1].x + 340 });
    expect(await workflowResolvers.Workflow.issues(out, {}, ctx)).toEqual(expect.arrayContaining([expect.objectContaining({ node_id: 'tool_2', level: 'ERROR', field: 'tool' })]));
    out = await call('Mutation', 'updateWorkflowNode', { workflow_id: id, node_id: 'tool_2', input: { config_json: '{"tool":"read_more","on_error":"branch"}', title: 'More' } }, ctx);
    expect(out.nodes.at(-1)).toMatchObject({ title: 'More', exits: ['next', 'error'] });
    out = await call('Mutation', 'addWorkflowNode', { workflow_id: id, input: { id: 'done', kind: 'end' } }, ctx);
    out = await call('Mutation', 'connectWorkflowNodes', { workflow_id: id, source: 'tool_2', target: 'done', exit: 'error' }, ctx);
    out = await call('Mutation', 'connectWorkflowNodes', { workflow_id: id, source: 'tool_2', target: 'done' }, ctx);
    expect(out.edges).toHaveLength(4);
    // The exit goes, and its arrow with it.
    out = await call('Mutation', 'updateWorkflowNode', { workflow_id: id, node_id: 'tool_2', input: { config_json: '{"tool":"read_more"}', replace_config: true } }, ctx);
    expect(out.edges.map((edge: { source_handle: string }) => edge.source_handle)).toEqual(['next', 'next', 'next']);
    out = await call('Mutation', 'removeWorkflowNode', { workflow_id: id, node_id: 'tool_2', bridge: true }, ctx);
    expect(out.edges.map((edge: { source: string; target: string }) => `${edge.source}>${edge.target}`)).toEqual(['start>tool', 'tool>done']);
    out = await call('Mutation', 'tidyWorkflow', { workflow_id: id }, ctx);
    expect(out.nodes.map((node: { x: number }) => node.x)).toEqual([40, 380, 720]);
    out = await call('Mutation', 'disconnectWorkflowNodes', { workflow_id: id, source: 'tool', target: 'done' }, ctx);
    expect(out.edges).toHaveLength(1);
    expect(out.version).toBe(11);
    const versions = await call('Query', 'workflowVersions', { workflow_id: id }, ctx);
    expect(versions[0]).toMatchObject({ version: 11, note: 'Disconnected tool from done', created_by_name: 'Asha Rao' });
    const back = await call('Mutation', 'restoreWorkflowVersion', { workflow_id: id, version: 10 }, ctx);
    expect(back).toMatchObject({ version: 12 });
    expect(back.edges).toHaveLength(2);
  });

  it('says why a change cannot be made', async () => {
    const ctx = ctxOf(await manager());
    const { id } = await call('Mutation', 'createWorkflow', { input: { name: 'Refusals' } }, ctx);
    const refused = async (name: string, args: object, message: string) => expect(call('Mutation', name, { workflow_id: id, id, ...args }, ctx)).rejects.toThrow(message);
    await refused('addWorkflowNode', { input: { kind: 'teleport' } }, 'no step kind called teleport');
    await refused('addWorkflowNode', { input: { kind: 'tool', after_node_id: 'ghost' } }, 'no step called ghost');
    await refused('addWorkflowNode', { input: { kind: 'tool', after_node_id: 'start', after_exit: 'yes' } }, 'does not leave by "yes"');
    await refused('addWorkflowNode', { input: { id: 'start', kind: 'tool' } }, 'already a step called start');
    await refused('addWorkflowNode', { input: { kind: 'tool', config_json: '[1]' } }, 'must be a JSON object');
    await refused('removeWorkflowNode', { node_id: 'start' }, 'needs its Start');
    await refused('connectWorkflowNodes', { source: 'start', target: 'start' }, 'cannot lead to itself');
    await refused('disconnectWorkflowNodes', { source: 'start', target: 'start' }, 'no such arrow');
    await refused('restoreWorkflowVersion', { version: 99 }, 'version is not there');
    await refused('saveWorkflowGraph', { graph: { nodes: [], edges: [] }, expected_version: 7 }, 'Somebody else changed');
    await refused('setWorkflowStatus', { status: 'ACTIVE' }, 'Fix the workflow first');
    await refused('createWorkflowFromTemplate', { key: 'nope' }, 'no such template');
    await expect(call('Mutation', 'createWorkflow', { input: { name: 'x' } }, ctx)).rejects.toThrow('at least 2 characters');
    await expect(call('Query', 'workflow', { id: 'nope' }, ctx)).rejects.toThrow('not there any more');
  });

  it('saves a whole drawing, copies it untrusted, and deletes it with its schedules off', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const graph = { nodes: [{ id: 'start', kind: 'start' }, { id: 'read', kind: 'tool', config_json: '{"tool":"read_rows"}' }], edges: [{ source: 'start', target: 'read' }, { source: 'start', target: 'read' }], inputs: [{ key: 'city' }] };
    const made = await call('Mutation', 'createWorkflow', { input: { name: 'Whole', approval_mode: 'TRUSTED' }, graph }, ctx);
    expect(made).toMatchObject({ version: 2, inputs: [{ key: 'city', label: 'city', type: 'TEXT' }] });
    expect(made.edges).toHaveLength(1);
    expect((await call('Mutation', 'setWorkflowStatus', { id: made.id, status: 'ACTIVE' }, ctx)).status).toBe('ACTIVE');
    const copy = await call('Mutation', 'duplicateWorkflow', { id: made.id }, ctx);
    expect(copy).toMatchObject({ name: 'Whole (copy)', status: 'DRAFT', source: 'COPY', approval_mode: 'RISKY' });
    // A save that breaks an active workflow pauses it.
    const broken = await call('Mutation', 'saveWorkflowGraph', { id: made.id, graph: { ...graph, nodes: [graph.nodes[0]], edges: [] } }, ctx);
    expect(broken.status).toBe('PAUSED');
    await call('Mutation', 'createWorkflowSchedule', { input: { workflow_id: made.id, cron: '0 9 * * *' } }, ctx);
    expect(await call('Mutation', 'deleteWorkflow', { id: made.id }, ctx)).toBe(true);
    expect(await WorkflowScheduleModel.findOne()).toMatchObject({ enabled: false, next_run_at: null });
    expect((await call('Query', 'workflowsTable', {}, ctx)).rows.map((row: { name: string }) => row.name)).toEqual(['Whole (copy)']);
  });

  it('forgets trust when the step’s tool changes', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const workflow = await workflowOf(actor, [step('send', 'tool', { tool: 'send_message' })], arrows('start>send'));
    const id = String(workflow._id);
    const trusted = await call('Mutation', 'trustWorkflowStep', { workflow_id: id, node_id: 'send', trusted: true }, ctx);
    expect(trusted.trusted_steps).toMatchObject([{ node_id: 'send', tool: 'send_message', by_name: 'Asha Rao' }]);
    const changed = await call('Mutation', 'updateWorkflowNode', { workflow_id: id, node_id: 'send', input: { config_json: '{"tool":"create_note"}' } }, ctx);
    expect(changed.trusted_steps).toEqual([]);
    expect((await call('Mutation', 'trustWorkflowStep', { workflow_id: id, node_id: 'send', trusted: false }, ctx)).trusted_steps).toEqual([]);
  });

  it('keeps a hundred versions', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [], []);
    await WorkflowModel.updateOne({ _id: workflow._id }, { $set: { version: 150 } });
    await call('Mutation', 'tidyWorkflow', { workflow_id: String(workflow._id) }, ctxOf(actor));
    expect(await WorkflowVersionModel.find({ workflow_id: workflow._id }).distinct('version')).toEqual([151]);
  });
});

describe('what a builder reads', () => {
  it('lists the step kinds, the tools by words and by area, and one tool’s arguments', async () => {
    const ctx = ctxOf(await manager());
    const kinds = await call('Query', 'workflowNodeKinds', {}, ctx);
    expect(kinds.kinds.find((kind: { kind: string }) => kind.kind === 'condition')).toMatchObject({ exits: ['yes', 'no'] });
    const found = await call('Query', 'workflowTools', { search: 'delete note' }, ctx);
    expect(found.tools[0]).toMatchObject({ name: 'delete_note', risk: 'DESTRUCTIVE', risky: true, parameters_json: null });
    expect((await call('Query', 'workflowTools', { category: 'finance', page_size: 500 }, ctx)).tools).toMatchObject([{ name: 'pay_host', always_asks: true }]);
    expect((await call('Query', 'workflowTools', { page: 2, page_size: 2 }, ctx)).tools).toHaveLength(2);
    expect(JSON.parse((await call('Query', 'workflowTool', { name: 'delete_note' }, ctx)).parameters_json).required).toEqual(['id']);
    await expect(call('Query', 'workflowTool', { name: 'workflows_run_workflow' }, ctx)).rejects.toThrow('no such tool');
    expect(await call('Query', 'workflowToolCategories', {}, ctx)).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'finance', count: 1 })]));
    expect((await call('Query', 'workflowTemplates', {}, ctx)).length).toBeGreaterThan(5);
    const own = await call('Mutation', 'createWorkflowFromTemplate', { key: 'goal' }, ctx);
    expect(own).toMatchObject({ name: 'Give an agent a goal', source: 'TEMPLATE', status: 'DRAFT' });
  });
});

describe('schedules', () => {
  it('start the workflow at their moment, once, as its owner', async () => {
    const owner = await manager();
    const ctx = ctxOf(await manager());
    const workflow = await workflowOf(owner, [step('end', 'end', { output: '{{input.city}}' })], arrows('start>end'));
    await WorkflowModel.updateOne({ _id: workflow._id }, { $set: { inputs: [{ key: 'city', type: 'TEXT' }] } });
    const made = await call('Mutation', 'createWorkflowSchedule', { input: { workflow_id: String(workflow._id), name: 'Daily', cron: '0 9 * * *', timezone: 'Asia/Kolkata', inputs_json: '{"city":"Lucknow"}', max_runs: 1 } }, ctx);
    expect(made).toMatchObject({ workflow_name: 'Test workflow', enabled: true, run_count: 0 });
    await WorkflowScheduleModel.updateOne({ _id: made.id }, { $set: { next_run_at: new Date(Date.now() - 1000) } });
    await Promise.all([tick(), tick()]);
    const runs = await WorkflowRunModel.find({ schedule_id: made.id });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ trigger: 'SCHEDULE', run_as: owner.id, started_by: '' });
    expect(await work(String(runs[0]._id))).toMatchObject({ status: 'SUCCEEDED', output: 'Lucknow' });
    // Used up: it has no next moment.
    const row = (await call('Query', 'workflowSchedulesTable', {}, ctx)).rows[0];
    expect(row).toMatchObject({ run_count: 1, next_run_at: null, last_run_id: String(runs[0]._id) });
  });

  it('pass over a moment the server missed, and say why one did not start', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const workflow = await workflowOf(actor, [step('end', 'end')], arrows('start>end'));
    const made = await call('Mutation', 'createWorkflowSchedule', { input: { workflow_id: String(workflow._id), cron: '0 9 * * *' } }, ctx);
    await WorkflowScheduleModel.updateOne({ _id: made.id }, { $set: { next_run_at: new Date(Date.now() - 3 * 3_600_000) } });
    await tick();
    expect((await WorkflowScheduleModel.findById(made.id))?.last_note).toContain('Passed over');
    await WorkflowModel.updateOne({ _id: workflow._id }, { $set: { status: 'DRAFT' } });
    await WorkflowScheduleModel.updateOne({ _id: made.id }, { $set: { next_run_at: new Date(Date.now() - 1000) } });
    await tick();
    expect((await WorkflowScheduleModel.findById(made.id))?.last_note).toBe('This workflow is not active');
    expect(await WorkflowRunModel.countDocuments()).toBe(0);
  });

  it('are changed, switched off and removed, and refused when they make no sense', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const workflow_id = String((await workflowOf(actor, [step('end', 'end')], arrows('start>end')))._id);
    const made = await call('Mutation', 'createWorkflowSchedule', { input: { workflow_id, cron: '0 9 * * *' } }, ctx);
    expect(await call('Mutation', 'updateWorkflowSchedule', { id: made.id, input: { workflow_id, cron: '30 9 * * 1', name: 'Mondays' } }, ctx)).toMatchObject({ name: 'Mondays', cron: '30 9 * * 1' });
    expect(await call('Mutation', 'setWorkflowScheduleEnabled', { id: made.id, enabled: false }, ctx)).toMatchObject({ enabled: false, next_run_at: null });
    expect(await call('Query', 'workflowCronPreview', { cron: '0 9 * * *', timezone: 'UTC' }, ctx)).toMatchObject({ timezone: 'UTC' });
    const refused = async (input: object, message: string) => expect(call('Mutation', 'createWorkflowSchedule', { input: { workflow_id, cron: '0 9 * * *', ...input } }, ctx)).rejects.toThrow(message);
    await refused({ cron: '* * * * *' }, 'every 5 minutes');
    await refused({ workflow_id: 'x' }, 'Choose a workflow');
    await refused({ workflow_id: '64b000000000000000000000' }, 'not there any more');
    await refused({ inputs_json: '[1]' }, 'must be an object');
    await refused({ inputs_json: '{' }, 'not JSON');
    await refused({ starts_at: 'soon' }, 'not a date');
    await refused({ starts_at: '2027-01-02', ends_at: '2027-01-01' }, 'after the start');
    expect(await call('Mutation', 'deleteWorkflowSchedule', { id: made.id }, ctx)).toBe(true);
    await expect(call('Mutation', 'deleteWorkflowSchedule', { id: made.id }, ctx)).rejects.toThrow('not there any more');
  });
});

describe('figures', () => {
  it('count what really ran, and leave TEST runs out', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const workflow = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows' })], arrows('start>read'));
    const id = String(workflow._id);
    await go(workflow, actor);
    await go(workflow, actor, { mode: 'TEST' });
    mockRunTool.mockResolvedValue({ outcome: { ok: false, error: { code: 'BOOM', message: 'It broke' } } });
    await go(workflow, actor);
    const board = await call('Query', 'workflowDashboard', { days: 7 }, ctx);
    expect(board).toMatchObject({ totals: { runs: 2, succeeded: 1, failed: 1, success_rate: 0.5 }, workflows_active: 1, paused: false, failure_causes: [{ code: 'BOOM', count: 1, message: 'It broke' }], top_workflows: [{ workflow_id: id, runs: 2 }] });
    expect(board.by_day).toHaveLength(1);
    const row = (await call('Query', 'workflowsTable', { query: { search: 'Test' } }, ctx)).rows[0];
    expect(row).toMatchObject({ run_count: 2, success_count: 1, failure_count: 1, success_rate: 0.5, rating: null, last_status: 'FAILED' });
    const stats = await call('Query', 'workflowNodeStats', { workflow_id: id }, ctx);
    expect(stats.find((one: { node_id: string }) => one.node_id === 'read')).toMatchObject({ executions: 3, succeeded: 2, failed: 1, last_error: 'It broke' });
    const executions = await call('Query', 'workflowNodeExecutions', { workflow_id: id, node_id: 'read', limit: 2 }, ctx);
    expect(executions).toMatchObject([{ status: 'FAILED', error_message: 'It broke' }, { status: 'SUCCEEDED' }]);
  });

  it('take ratings once per person per run, and show the score they make', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const workflow = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows' })], arrows('start>read'));
    const run = await go(workflow, actor);
    const rate = (stars: number, who = ctx) => call('Mutation', 'rateWorkflow', { input: { workflow_id: String(workflow._id), run_id: String(run._id), stars, comment: 'ok' } }, who);
    await rate(2);
    expect(await rate(5)).toMatchObject({ stars: 5, user_name: 'Asha Rao' });
    await rate(3, ctxOf(await manager()));
    await expect(rate(6)).rejects.toThrow('1 to 5 stars');
    expect(await workflowResolvers.WorkflowRun.my_rating({ id: String(run._id) }, {}, ctx)).toBe(5);
    const insights = await call('Query', 'workflowInsights', { workflow_id: String(workflow._id) }, ctx);
    expect(insights).toMatchObject({ rating: 4, rating_count: 2, parts: { success_rate: 1, useful_rate: 1, rating: 0.8, decision_accuracy: null }, score: 95 });
    const other = await workflowOf(actor, [step('end', 'end')], arrows('start>end'));
    await expect(call('Mutation', 'rateWorkflow', { input: { workflow_id: String(other._id), run_id: String(run._id), stars: 4 } }, ctx)).rejects.toThrow('another workflow');
  });

  it('read a run with its steps, its way back, and one step whole', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const run = await go(await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows', args: { query: 'x' } })], arrows('start>read')), actor);
    const out = await call('Query', 'workflowRun', { id: String(run._id) }, ctx);
    expect(out).toMatchObject({ status: 'SUCCEEDED', started_by_name: 'Asha Rao', run_as_name: 'Asha Rao', output_json: '{"rows":[1],"total":1}' });
    const steps = await workflowResolvers.WorkflowRun.steps(out, {}, ctx);
    expect(steps.map((one) => one.key)).toEqual(['start', 'read']);
    expect(JSON.parse(steps[1].input_json)).toEqual({ tool: 'read_rows', args: { query: 'x' } });
    expect(await call('Query', 'workflowRunStep', { id: steps[1].id }, ctx)).toMatchObject({ tool: 'read_rows', output_cut: false });
    await expect(call('Query', 'workflowRunStep', { id: 'nope' }, ctx)).rejects.toThrow('not there any more');
    expect(await call('Query', 'workflowRunRevertPlan', { run_id: String(run._id) }, ctx)).toEqual([]);
    expect((await call('Query', 'workflowRunsTable', { query: { filters: [{ field: 'status', op: 'eq', value: 'SUCCEEDED' }] } }, ctx)).rows).toHaveLength(1);
  });
});

describe('settings', () => {
  it('are saved within their limits, and pause and resume everything', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    expect(await call('Query', 'workflowSettings', {}, ctx)).toMatchObject({ paused: false, max_parallel_runs: 4, always_ask_categories: expect.arrayContaining(['finance']) });
    expect(await call('Mutation', 'updateWorkflowSettings', { input: { max_parallel_runs: 2, default_model: null } }, ctx)).toMatchObject({ max_parallel_runs: 2, updated_by_name: 'Asha Rao' });
    await expect(call('Mutation', 'updateWorkflowSettings', { input: { max_parallel_runs: 99 } }, ctx)).rejects.toThrow('At most 20');
    expect(await call('Mutation', 'updateWorkflowSafety', { input: { always_ask_categories: ['crm'], blocked_tools: ['pay_host'] } }, ctx)).toMatchObject({ always_ask_categories: ['crm'], blocked_tools: ['pay_host'] });
    expect(await call('Mutation', 'pauseAllWorkflows', {}, ctx)).toMatchObject({ paused: true, paused_by_name: 'Asha Rao' });
    expect(await call('Mutation', 'resumeAllWorkflows', {}, ctxOf(actor, true))).toMatchObject({ paused: false });
  });
});
