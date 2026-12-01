/**
 * What the console's other screens send: approvals, decision logs, lessons,
 * templates, run controls and suggestions. Through the resolvers, against a real
 * database.
 */
import type { AuthUser, GraphQLContext } from '@context';
import { workflowResolvers } from '../../graphql/workflow.resolver';
import { WorkflowImprovementModel } from '../../models/workflow.model';
import { WorkflowApprovalModel, WorkflowDecisionModel } from '../../models/workflowControl.model';
import { WorkflowRunModel } from '../../models/workflowRun.model';
import { WORKFLOW_TEMPLATES } from '../../services/templates';
import { arrows, go, manager, step, workflowOf } from './workflow.testkit';

jest.mock('@microservices/mcp/execute/pipeline', () => ({ runToolCall: async () => ({ outcome: { ok: true, data: { id: 'n1' } } }) }));
jest.mock('@microservices/mcp/catalog/catalog', () => ({ getCatalog: () => jest.requireActual('./workflow.testkit').fakeCatalog() }));
jest.mock('@microservices/mcp/catalog/visibility', () => ({ refusalFor: () => null, REFUSAL_MESSAGES: {} }));
jest.mock('@microservices/mcp/settings/settings.service', () => ({ mcpSettingsService: { get: async () => ({}) } }));
jest.mock('@modules/ai/askDuncit/mcp/askDuncit.session', () => ({ askDuncitApollo: () => ({}) }));
jest.mock('@config/queue', () => ({ enqueue: async () => true, startWorker: jest.fn() }));
jest.mock('../../services/notify', () => ({ notifyApproval: jest.fn(), notifyFailure: jest.fn(), notifyInApp: async () => true, emailPeople: async () => 1, workflowUrl: (path: string) => path }));

jest.setTimeout(60_000);

type Resolver = (parent: unknown, args: never, ctx: GraphQLContext) => unknown;
const ctxOf = (user: AuthUser) => ({ user }) as unknown as GraphQLContext;
/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- the answers are read field by field */
const call = async (kind: 'Query' | 'Mutation', name: string, args: object, ctx: GraphQLContext): Promise<any> => (workflowResolvers[kind] as Record<string, Resolver>)[name](null, args as never, ctx);

const waiting = async (actor: AuthUser) => {
  const workflow = await workflowOf(actor, [step('ask', 'approval', { title: 'Go on?' }), step('end', 'end', { output: 'x' })], arrows('start>ask', 'ask:approved>end'));
  return { workflow, run: await go(workflow, actor) };
};

const logged = async (actor: AuthUser) => {
  const { workflow, run } = await waiting(actor);
  return WorkflowDecisionModel.create({ run_id: run._id, workflow_id: workflow._id, workflow_name: workflow.name, node_id: 'pick', step_key: 'pick', kind: 'DECISION', question: 'Good?', options: ['go', 'again'], choice: 'go', choice_label: 'Go on', reasoning: 'Fine', confidence: 0.8, made_by: 'AI', ai_model: 'gpt-test', mode: 'LIVE' });
};

describe('approvals', () => {
  it('are listed with what is asked, answered by a person, and say by whom', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const { run } = await waiting(actor);
    const table = await call('Query', 'workflowApprovalsTable', { query: { filters: [{ field: 'status', op: 'eq', value: 'PENDING' }] } }, ctx);
    const row = table.rows.find((one: { run_id: string }) => one.run_id === String(run._id));
    expect(row).toMatchObject({ title: 'Go on?', status: 'PENDING', kind: 'STEP', decided_by_name: '' });
    const answered = await call('Mutation', 'decideWorkflowApproval', { id: row.id, input: { approve: true, note: 'Fine' } }, ctx);
    expect(answered).toMatchObject({ status: 'APPROVED', decided_by_name: 'Asha Rao', note: 'Fine' });
    await expect(call('Mutation', 'decideWorkflowApproval', { id: row.id, input: { approve: true } }, ctx)).rejects.toThrow();
    expect(await WorkflowApprovalModel.countDocuments({ run_id: run._id, status: 'PENDING' })).toBe(0);
  });
});

describe('agentic decision logs', () => {
  it('are listed, reviewed, and a correction becomes a lesson that is listed too', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const decision = await logged(actor);
    const table = await call('Query', 'workflowDecisionsTable', { query: {} }, ctx);
    expect(table.rows[0]).toMatchObject({ question: 'Good?', choice_label: 'Go on', confidence: 0.8, model: 'gpt-test', verdict: 'PENDING' });
    await expect(call('Mutation', 'reviewWorkflowDecision', { id: String(decision._id), input: { verdict: 'WRONG' } }, ctx)).rejects.toThrow('Say what should have been done');
    const reviewed = await call('Mutation', 'reviewWorkflowDecision', { id: String(decision._id), input: { verdict: 'WRONG', better_choice: 'again', lesson: 'Check for repeats' } }, ctx);
    expect(reviewed).toMatchObject({ verdict: 'WRONG', better_choice: 'again', reviewed_by_name: 'Asha Rao' });
    const lessons = await call('Query', 'workflowLessonsTable', { query: {} }, ctx);
    expect(lessons.rows[0]).toMatchObject({ text: 'Check for repeats', active: true, created_by_name: 'Asha Rao', workflow_name: 'Test workflow' });
  });

  it('a lesson can be written, changed and removed', async () => {
    const ctx = ctxOf(await manager());
    const made = await call('Mutation', 'createWorkflowLesson', { input: { text: 'Prefer reels' } }, ctx);
    expect(made).toMatchObject({ text: 'Prefer reels', workflow_id: '', workflow_name: '' });
    expect(await call('Mutation', 'updateWorkflowLesson', { id: made.id, input: { text: 'Prefer posts', active: false } }, ctx)).toMatchObject({ text: 'Prefer posts', active: false });
    expect(await call('Mutation', 'deleteWorkflowLesson', { id: made.id }, ctx)).toBe(true);
    await expect(call('Mutation', 'deleteWorkflowLesson', { id: made.id }, ctx)).rejects.toThrow('not there any more');
  });
});

describe('templates', () => {
  it('every one is listed and makes a draft of its own name or another', async () => {
    const ctx = ctxOf(await manager());
    expect((await call('Query', 'workflowTemplates', {}, ctx)).map((one: { key: string }) => one.key)).toEqual(WORKFLOW_TEMPLATES.map((one) => one.key));
    for (const { key, name, area } of WORKFLOW_TEMPLATES) {
      expect(await call('Mutation', 'createWorkflowFromTemplate', { key }, ctx)).toMatchObject({ name, tags: [area], status: 'DRAFT', source: 'TEMPLATE' });
    }
    expect(await call('Mutation', 'createWorkflowFromTemplate', { key: WORKFLOW_TEMPLATES[0].key, name: ' Mine ' }, ctx)).toMatchObject({ name: 'Mine' });
    await expect(call('Mutation', 'createWorkflowFromTemplate', { key: 'nope' }, ctx)).rejects.toThrow('no such template');
  });
});

describe('run controls', () => {
  it('pause, resume and stop what can be, and say why not otherwise', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const { run } = await waiting(actor);
    const id = String(run._id);
    await expect(call('Mutation', 'pauseWorkflowRun', { id }, ctx)).rejects.toThrow('Only a run that is working');
    await expect(call('Mutation', 'resumeWorkflowRun', { id }, ctx)).rejects.toThrow('not paused');
    await WorkflowRunModel.updateOne({ _id: id }, { $set: { status: 'QUEUED' } });
    expect(await call('Mutation', 'pauseWorkflowRun', { id }, ctx)).toMatchObject({ status: 'PAUSED' });
    expect(await call('Mutation', 'resumeWorkflowRun', { id }, ctx)).toMatchObject({ status: 'QUEUED' });
    expect(await call('Mutation', 'stopWorkflowRun', { id }, ctx)).toMatchObject({ status: 'STOPPED' });
    await expect(call('Mutation', 'stopWorkflowRun', { id }, ctx)).rejects.toThrow('already ended');
    expect(await call('Mutation', 'retryWorkflowRun', { id }, ctx)).toMatchObject({ status: 'QUEUED' });
  });

  it('take a live run’s working time from when its work began', async () => {
    const actor = await manager();
    const { run } = await waiting(actor);
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { status: 'RUNNING', active_ms: 1000, working_since: new Date(Date.now() - 5000) } });
    const out = await call('Query', 'workflowRun', { id: String(run._id) }, ctxOf(actor));
    expect(out.active_ms).toBeGreaterThanOrEqual(6000);
    expect(out.active_ms).toBeLessThan(20_000);
  });

  it('run again, take back and delete go through', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const run = await go(await workflowOf(actor, [step('end', 'end', { output: 'x' })], arrows('start>end')), actor);
    const again = await call('Mutation', 'rerunWorkflow', { run_id: String(run._id) }, ctx);
    expect(again).toMatchObject({ trigger: 'RERUN', status: 'QUEUED' });
    await expect(call('Mutation', 'revertWorkflowRun', { id: String(run._id) }, ctx)).rejects.toThrow();
    expect(await call('Mutation', 'deleteWorkflowRun', { id: String(run._id) }, ctx)).toBe(true);
    await expect(call('Query', 'workflowRun', { id: String(run._id) }, ctx)).rejects.toThrow('not there any more');
  });
});

describe('suggestions', () => {
  it('are listed and marked done or dismissed', async () => {
    const actor = await manager();
    const ctx = ctxOf(actor);
    const { workflow } = await waiting(actor);
    const made = await WorkflowImprovementModel.create({ workflow_id: workflow._id, title: 'Check first', detail: 'Add a check', impact: 'HIGH' });
    expect(await call('Query', 'workflowImprovements', { workflow_id: String(workflow._id) }, ctx)).toEqual([expect.objectContaining({ title: 'Check first', status: 'NEW' })]);
    expect(await call('Mutation', 'setWorkflowImprovementStatus', { id: String(made._id), status: 'APPLIED' }, ctx)).toMatchObject({ status: 'APPLIED' });
    await expect(call('Mutation', 'setWorkflowImprovementStatus', { id: 'nope', status: 'APPLIED' }, ctx)).rejects.toThrow('not there any more');
  });
});

describe('a workflow’s details', () => {
  it('are changed without a new version, and keep what was not sent', async () => {
    const actor = await manager();
    const { workflow } = await waiting(actor);
    const out = await call('Mutation', 'updateWorkflow', { id: String(workflow._id), input: { name: 'Renamed', tags: ['weekly'], max_minutes: null } }, ctxOf(actor));
    expect(out).toMatchObject({ name: 'Renamed', tags: ['weekly'], version: workflow.version, max_minutes: workflow.max_minutes });
  });
});
