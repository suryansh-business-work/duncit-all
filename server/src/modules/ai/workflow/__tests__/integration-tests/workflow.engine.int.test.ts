/**
 * The engine against a real database: branches and joins, loops, waits that
 * carry on where they were, approvals that run exactly what was read, failures,
 * pause, stop, a server that goes away, and taking changes back. The tools are
 * stand-ins; everything else is the real engine.
 */
import { WorkflowApprovalModel, WorkflowDecisionModel, WorkflowSettingsModel } from '../../models/workflowControl.model';
import { WorkflowModel } from '../../models/workflow.model';
import { WorkflowRunModel, WorkflowStepModel } from '../../models/workflowRun.model';
import { tick } from '../../engine/dispatch';
import { decideApproval } from '../../services/approvals.service';
import { trustStep } from '../../services/definitions.service';
import { nodeStats } from '../../services/insights.service';
import { revertPlan, revertRun } from '../../services/revert.service';
import { deleteRun, pauseRun, rerun, resumeAll, resumeRun, retryRun, startRun, stopRun } from '../../services/runs.service';
import { setWorkflowsPaused } from '../../services/settings.service';
import { arrows, fakeCatalog, go, manager, step, stepAt, stepsOf, work, workflowOf } from './workflow.testkit';

const mockRunTool = jest.fn();
const mockNotify = jest.fn();

jest.mock('@microservices/mcp/execute/pipeline', () => ({ runToolCall: (...args: unknown[]) => mockRunTool(...args) }));
jest.mock('@microservices/mcp/catalog/catalog', () => ({ getCatalog: () => jest.requireActual('./workflow.testkit').fakeCatalog() }));
jest.mock('@microservices/mcp/catalog/visibility', () => ({ refusalFor: () => null, REFUSAL_MESSAGES: {} }));
jest.mock('@microservices/mcp/settings/settings.service', () => ({ mcpSettingsService: { get: async () => ({}) } }));
jest.mock('@modules/ai/askDuncit/mcp/askDuncit.session', () => ({ askDuncitApollo: () => ({}) }));
jest.mock('@config/queue', () => ({ enqueue: async () => true, startWorker: jest.fn() }));
jest.mock('../../services/notify', () => ({
  notifyApproval: (...args: unknown[]) => mockNotify('approval', ...args),
  notifyFailure: (...args: unknown[]) => mockNotify('failure', ...args),
  notifyInApp: async () => true,
  emailPeople: async () => 1,
  workflowUrl: (path: string) => path,
}));

jest.setTimeout(60_000);

const answers = new Map<string, (args: Record<string, unknown>) => unknown>();
const calls = (name?: string) => mockRunTool.mock.calls.filter((call) => !name || call[1] === name).map((call) => call[2] as Record<string, unknown>);

beforeEach(() => {
  answers.clear();
  mockRunTool.mockReset().mockImplementation(async (_session: unknown, name: string, args: Record<string, unknown>) => {
    const answer = answers.get(name);
    const data = answer ? answer(args) : { ok: true };
    return { outcome: data instanceof Error ? { ok: false, error: { code: data.name === 'Error' ? 'ERROR' : data.name, message: data.message } } : { ok: true, data } };
  });
});

const approvalOf = () => WorkflowApprovalModel.findOne({ status: 'PENDING' }).orFail();

describe('a run from start to end', () => {
  it('passes results on, and answers what Finish says', async () => {
    const actor = await manager();
    answers.set('read_rows', () => ({ rows: [{ name: 'A' }, { name: 'B' }], total: 2 }));
    const workflow = await workflowOf(
      actor,
      [step('read', 'tool', { tool: 'read_rows', args: { query: 'x' } }), step('name', 'set_variable', { name: 'first', value: '{{steps.read.rows.0.name}}' }), step('end', 'end', { output: { first: '{{vars.first}}', count: '{{steps.read.rows | count}}' }, message: 'Read {{steps.read.total}}' })],
      arrows('start>read', 'read>name', 'name>end')
    );
    const run = await go(workflow, actor);
    expect(run).toMatchObject({ status: 'SUCCEEDED', output: { first: 'A', count: 2 }, message: 'Read 2', no_output: false, tool_calls: 1, changes: 0 });
    expect(calls('read_rows')[0]).toMatchObject({ query: 'x', mcp_guard: 'block' });
    expect(await WorkflowModel.findById(workflow._id)).toMatchObject({ run_count: 1, success_count: 1, failure_count: 0, last_status: 'SUCCEEDED' });
  });

  it('takes one branch, passes over the other, and joins again', async () => {
    const actor = await manager();
    const workflow = await workflowOf(
      actor,
      [step('is', 'condition', { rules: [{ left: '1', operator: 'equals', right: '1' }] }), step('yes', 'set_variable', { name: 'a', value: 'yes' }), step('no', 'set_variable', { name: 'a', value: 'no' }), step('join', 'merge'), step('end', 'end', { output: '{{vars.a}}' })],
      arrows('start>is', 'is:yes>yes', 'is:no>no', 'yes>join', 'no>join', 'join>end')
    );
    const run = await go(workflow, actor);
    expect(run).toMatchObject({ status: 'SUCCEEDED', output: 'yes' });
    expect(Object.keys(await stepsOf(run)).sort()).toEqual(['end', 'is', 'join', 'start', 'yes']);
  });

  it('runs the same steps for each item, keeps each result, and goes on past a failed one', async () => {
    const actor = await manager();
    answers.set('read_rows', () => ({ rows: ['a', 'b', 'c'], total: 3 }));
    answers.set('read_more', ({ query }) => (query === 'b' ? new Error('b is broken') : { got: query }));
    const workflow = await workflowOf(
      actor,
      [step('read', 'tool', { tool: 'read_rows' }), step('each', 'loop', { items: '{{steps.read}}', stop_on_error: false, collect: '{{steps.more.got}}-{{index}}' }), step('more', 'tool', { tool: 'read_more', args: { query: '{{item}}' } }), step('end', 'end', { output: '{{steps.each}}' })],
      arrows('start>read', 'read>each', 'each:each>more', 'each:done>end')
    );
    const run = await go(workflow, actor);
    expect(run.output).toEqual({ items: ['a-0', 'c-2'], count: 2, failed: [{ index: 1, message: 'b is broken' }] });
    expect(await stepsOf(run)).toMatchObject({ 'each[0]/more': 'SUCCEEDED', 'each[1]/more': 'FAILED', 'each[2]/more': 'SUCCEEDED', each: 'SUCCEEDED' });
    const stats = await nodeStats(String(workflow._id));
    expect(stats.find((row) => row.node_id === 'more')).toMatchObject({ executions: 3, succeeded: 2, failed: 1 });
  });

  it('says when it ran and brought nothing back, and can leave by the empty exit', async () => {
    const actor = await manager();
    answers.set('read_rows', () => ({ rows: [], total: 0 }));
    const plain = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows' })], arrows('start>read'));
    expect(await go(plain, actor)).toMatchObject({ status: 'SUCCEEDED', no_output: true });
    expect(await WorkflowModel.findById(plain._id)).toMatchObject({ empty_count: 1 });
    const branch = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows', on_empty: 'branch' }), step('none', 'end', { output: 'nothing' })], arrows('start>read', 'read:empty>none'));
    expect(await go(branch, actor)).toMatchObject({ output: 'nothing' });
    const strict = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows', on_empty: 'fail' })], arrows('start>read'));
    expect(await go(strict, actor)).toMatchObject({ status: 'FAILED', error_code: 'NO_OUTPUT', error_node_id: 'read' });
  });
});

describe('failures', () => {
  it('fails with the step and its message, tells the owner, and carries on from there', async () => {
    const actor = await manager();
    let broken = true;
    answers.set('read_more', () => (broken ? new Error('The service is down') : { fine: true }));
    const workflow = await workflowOf(actor, [step('first', 'tool', { tool: 'create_note', args: { text: 'one' } }), step('second', 'tool', { tool: 'read_more' })], arrows('start>first', 'first>second'));
    const run = await go(workflow, actor);
    expect(run).toMatchObject({ status: 'FAILED', error_code: 'ERROR', error_message: 'The service is down', error_node_id: 'second', changes: 1 });
    expect(mockNotify).toHaveBeenCalledWith('failure', expect.anything(), actor.id);
    broken = false;
    await retryRun(String(run._id), { mode: 'RETRY' });
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED', output: { fine: true }, error_message: '' });
    // What had worked was not done a second time.
    expect(calls('create_note')).toHaveLength(1);
  });

  it('can go on without the failed step', async () => {
    const actor = await manager();
    answers.set('read_more', () => new Error('no'));
    const workflow = await workflowOf(actor, [step('second', 'tool', { tool: 'read_more' }), step('end', 'end', { output: 'went on' })], arrows('start>second', 'second>end'));
    const run = await go(workflow, actor);
    await retryRun(String(run._id), { mode: 'SKIP' });
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED', output: 'went on' });
    expect((await stepsOf(run)).second).toBe('SKIPPED');
    await expect(retryRun(String(run._id), { mode: 'RETRY' })).rejects.toThrow('Only a failed or stopped run');
  });

  it('leaves by the error exit, or carries on, when the step says so', async () => {
    const actor = await manager();
    answers.set('read_more', () => new Error('no'));
    const branch = await workflowOf(actor, [step('a', 'tool', { tool: 'read_more', on_error: 'branch' }), step('rescue', 'end', { output: '{{steps.a.error.message}}' })], arrows('start>a', 'a:error>rescue'));
    expect(await go(branch, actor)).toMatchObject({ status: 'SUCCEEDED', output: 'no' });
    const on = await workflowOf(actor, [step('a', 'tool', { tool: 'read_more', on_error: 'continue' }), step('end', 'end', { output: 'ok' })], arrows('start>a', 'a>end'));
    expect(await go(on, actor)).toMatchObject({ status: 'SUCCEEDED', output: 'ok' });
  });

  it('tries an outage again, and never a refusal', async () => {
    const actor = await manager();
    answers.set('read_more', () => Object.assign(new Error('busy'), { name: 'RATE_LIMITED' }));
    const again = await workflowOf(actor, [step('a', 'tool', { tool: 'read_more', retries: 1, retry_wait_seconds: 1 })], arrows('start>a'));
    const run = await go(again, actor);
    expect(run.status).toBe('FAILED');
    expect((await stepAt(run, 'a')).attempts).toBe(2);
    answers.set('read_more', () => Object.assign(new Error('not yours'), { name: 'FORBIDDEN' }));
    const refused = await go(again, actor);
    expect(refused).toMatchObject({ error_code: 'DENIED', error_message: 'not yours' });
    expect((await stepAt(refused, 'a')).attempts).toBe(1);
  });

  it('fails as the workflow says, through a check or a Finish', async () => {
    const actor = await manager();
    const check = await workflowOf(actor, [step('c', 'assert', { rules: [{ left: '1', operator: 'equals', right: '2' }], message: 'Not equal', on_fail: 'stop' })], arrows('start>c'));
    expect(await go(check, actor)).toMatchObject({ status: 'FAILED', error_code: 'CHECK_FAILED', error_message: 'Not equal' });
    const end = await workflowOf(actor, [step('e', 'end', { status: 'FAILED', message: 'Too many bugs' })], arrows('start>e'));
    expect(await go(end, actor)).toMatchObject({ status: 'FAILED', error_code: 'ENDED_AS_FAILED', error_message: 'Too many bugs' });
  });
});

describe('approvals', () => {
  it('waits for a person, then runs exactly what they read', async () => {
    const actor = await manager();
    answers.set('read_rows', () => ({ text: `at ${mockRunTool.mock.calls.length}` }));
    const workflow = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows' }), step('send', 'tool', { tool: 'send_message', args: { text: '{{steps.read.text}}' } })], arrows('start>read', 'read>send'));
    const run = await go(workflow, actor);
    expect(run).toMatchObject({ status: 'WAITING', wait_kind: 'APPROVAL' });
    expect(calls('send_message')).toHaveLength(0);
    const approval = await approvalOf();
    expect(approval).toMatchObject({ kind: 'CHANGE', tool: 'send_message', args: { text: 'at 1' }, step_key: 'send' });
    await decideApproval(String(approval._id), { approve: true }, actor);
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED', changes: 1 });
    expect(calls('send_message')[0]).toMatchObject({ text: 'at 1', mcp_reason: expect.stringContaining('Test workflow') });
    expect(calls('read_rows')).toHaveLength(1);
    await expect(decideApproval(String(approval._id), { approve: false }, actor)).rejects.toThrow('already answered');
  });

  it('never runs what a person rejected, or nobody answered in time', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('send', 'tool', { tool: 'send_message' })], arrows('start>send'));
    const run = await go(workflow, actor);
    await decideApproval(String((await approvalOf())._id), { approve: false, note: 'Wrong people.' }, actor);
    expect(await work(String(run._id))).toMatchObject({ status: 'FAILED', error_code: 'REJECTED', error_message: 'A person rejected this. Wrong people.' });
    const late = await go(workflow, actor);
    await WorkflowApprovalModel.updateMany({ status: 'PENDING' }, { $set: { expires_at: new Date(Date.now() - 1000) } });
    await tick();
    expect(await work(String(late._id))).toMatchObject({ status: 'FAILED', error_code: 'EXPIRED' });
    expect(calls('send_message')).toHaveLength(0);
  });

  it('does not ask for a step a person trusted, but always for money', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('send', 'tool', { tool: 'send_message' }), step('pay', 'tool', { tool: 'pay_host' })], arrows('start>send', 'send>pay'));
    await trustStep(String(workflow._id), 'send', true, actor);
    await trustStep(String(workflow._id), 'pay', true, actor);
    const run = await go(workflow, actor);
    expect(calls('send_message')).toHaveLength(1);
    expect(run.status).toBe('WAITING');
    expect((await approvalOf()).tool).toBe('pay_host');
    await expect(trustStep(String(workflow._id), 'start', true, actor)).rejects.toThrow('can be trusted');
  });

  it('asks a person where the drawing says so, and takes the exit they choose', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('ask', 'approval', { title: 'Go?', message: 'Look' }), step('yes', 'end', { output: 'went' }), step('no', 'end', { output: 'stayed' })], arrows('start>ask', 'ask:approved>yes', 'ask:rejected>no'));
    const run = await go(workflow, actor);
    expect(await approvalOf()).toMatchObject({ kind: 'STEP', title: 'Go?' });
    await decideApproval(String((await approvalOf())._id), { approve: false }, actor);
    expect(await work(String(run._id))).toMatchObject({ output: 'stayed' });
  });

  it('holds back only what comes after a wait', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('ask', 'approval', { title: 'Go?' }), step('read', 'tool', { tool: 'read_rows' }), step('join', 'merge'), step('end', 'end', { output: 'both' })], arrows('start>ask', 'start>read', 'ask:approved>join', 'read>join', 'join>end'));
    const run = await go(workflow, actor);
    expect(await stepsOf(run)).toMatchObject({ ask: 'WAITING', read: 'SUCCEEDED' });
    await decideApproval(String((await approvalOf())._id), { approve: true }, actor);
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED', output: 'both' });
  });
});

describe('TEST runs', () => {
  it('read for real, change nothing, ask nobody and are not counted', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('read', 'tool', { tool: 'read_rows' }), step('send', 'tool', { tool: 'send_message', args: { text: 'hi' } }), step('ask', 'approval', { title: 'Go?' }), step('wait', 'delay', {}), step('end', 'end', { output: '{{steps.send}}' })], arrows('start>read', 'read>send', 'send>ask', 'ask:approved>wait', 'wait>end'));
    const run = await go(workflow, actor, { mode: 'TEST' });
    expect(run).toMatchObject({ status: 'SUCCEEDED', changes: 0, output: { simulated: true, tool: 'send_message', would_run_with: { text: 'hi' } } });
    expect(calls().length).toBe(1);
    expect(await WorkflowApprovalModel.countDocuments()).toBe(0);
    expect((await WorkflowModel.findById(workflow._id))?.run_count).toBe(0);
  });
});

describe('waiting, pausing and stopping', () => {
  it('waits for its time and carries on', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('wait', 'delay', { amount: 2, unit: 'HOURS' }), step('end', 'end', { output: 'later' })], arrows('start>wait', 'wait>end'));
    const run = await go(workflow, actor);
    expect(run).toMatchObject({ status: 'WAITING', wait_kind: 'DELAY' });
    expect((run.resume_at as Date).getTime()).toBeGreaterThan(Date.now() + 7_000_000);
    await tick();
    expect((await WorkflowRunModel.findById(run._id))?.status).toBe('WAITING');
    await WorkflowStepModel.updateOne({ run_id: run._id, key: 'wait' }, { $set: { resume_at: new Date(Date.now() - 1) } });
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { resume_at: new Date(Date.now() - 1) } });
    await tick();
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED', output: 'later' });
  });

  it('pauses before its next step and resumes there', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('a', 'tool', { tool: 'read_rows' }), step('b', 'tool', { tool: 'read_more' })], arrows('start>a', 'a>b'));
    answers.set('read_rows', () => {
      WorkflowRunModel.collection.updateMany({}, { $set: { control: 'PAUSE' } }).catch(() => undefined);
      return new Promise((resolve) => setTimeout(() => resolve({ done: true }), 30));
    });
    mockRunTool.mockImplementation(async (_s: unknown, name: string) => ({ outcome: { ok: true, data: await (answers.get(name)?.({}) ?? { ok: 1 }) } }));
    const run = await go(workflow, actor);
    expect(run.status).toBe('PAUSED');
    expect(Object.keys(await stepsOf(run)).sort()).toEqual(['a', 'start']);
    await resumeRun(String(run._id));
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED' });
    await expect(resumeRun(String(run._id))).rejects.toThrow('not paused');
    await expect(pauseRun(String(run._id))).rejects.toThrow('working');
  });

  it('stops a waiting run at once, with what it asked for', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('ask', 'approval', { title: 'Go?' })], arrows('start>ask'));
    const run = await go(workflow, actor);
    expect(await stopRun(String(run._id), 'NOW')).toMatchObject({ status: 'STOPPED' });
    expect(await WorkflowApprovalModel.findOne()).toMatchObject({ status: 'CANCELLED' });
    await expect(stopRun(String(run._id), 'NOW')).rejects.toThrow('already ended');
  });

  it('starts nothing and carries nothing on while everything is paused', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('a', 'tool', { tool: 'read_rows' }), step('b', 'tool', { tool: 'read_more' })], arrows('start>a', 'a>b'));
    answers.set('read_rows', () => {
      WorkflowSettingsModel.collection.updateOne({ key: 'default' }, { $set: { paused: true } }, { upsert: true }).catch(() => undefined);
      return { ok: true };
    });
    mockRunTool.mockImplementationOnce(async () => {
      await WorkflowSettingsModel.collection.updateOne({ key: 'default' }, { $set: { paused: true } }, { upsert: true });
      return { outcome: { ok: true, data: 1 } };
    });
    const run = await go(workflow, actor);
    expect([run.status, run.wait_kind, run.error_message]).toEqual(['PAUSED', 'SETTINGS', '']);
    await expect(startRun({ workflowId: String(workflow._id), actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL' })).rejects.toThrow('paused');
    await setWorkflowsPaused(false, actor);
    expect(await resumeAll()).toBe(1);
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED' });
  });

  it('runs one at a time unless the workflow allows more', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('ask', 'approval', { title: 'Go?' })], arrows('start>ask'));
    await go(workflow, actor);
    await expect(go(workflow, actor)).rejects.toThrow('still going');
    const skipped = await startRun({ workflowId: String(workflow._id), inputs: {}, mode: 'LIVE', trigger: 'SCHEDULE' });
    expect(skipped).toMatchObject({ status: 'SKIPPED' });
    await WorkflowModel.updateOne({ _id: workflow._id }, { $set: { concurrency: 'QUEUE' } });
    expect(await startRun({ workflowId: String(workflow._id), actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL' })).toMatchObject({ status: 'QUEUED', message: 'Waits for the run before it.' });
    await WorkflowModel.updateOne({ _id: workflow._id }, { $set: { concurrency: 'ALLOW' } });
    expect((await go(workflow, actor)).status).toBe('WAITING');
  });
});

describe('a server that goes away', () => {
  it('does a read again, and never a change that may have gone out', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('note', 'tool', { tool: 'create_note', args: { text: 'x' } })], arrows('start>note'));
    const run = await startRun({ workflowId: String(workflow._id), actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL' });
    // As the server that died left it: the change was on its way.
    await WorkflowStepModel.create({ run_id: run._id, workflow_id: workflow._id, key: 'note', node_id: 'note', kind: 'tool', status: 'RUNNING', in_flight: true });
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { status: 'RUNNING', worker_id: 'gone', lease_until: new Date(Date.now() - 1) } });
    await tick();
    expect((await WorkflowRunModel.findById(run._id))?.status).toBe('QUEUED');
    expect(await work(String(run._id))).toMatchObject({ status: 'FAILED', error_code: 'INTERRUPTED', recoveries: 1 });
    expect(calls('create_note')).toHaveLength(0);
    expect((await stepAt(run, 'note')).status).toBe('INTERRUPTED');
  });

  it('gives up on a run that loses its server again and again', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('a', 'tool', { tool: 'read_rows' })], arrows('start>a'));
    const run = await startRun({ workflowId: String(workflow._id), actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL' });
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { status: 'RUNNING', worker_id: 'gone', lease_until: new Date(0), recoveries: 3 } });
    await tick();
    expect(await WorkflowRunModel.findById(run._id)).toMatchObject({ status: 'FAILED', error_code: 'LOST' });
  });
});

describe('another workflow as a step', () => {
  it('waits for it and reads its output', async () => {
    const actor = await manager();
    const inner = await workflowOf(actor, [step('end', 'end', { output: { n: 7 } })], arrows('start>end'));
    const outer = await workflowOf(actor, [step('sub', 'subflow', { workflow_id: String(inner._id) }), step('end', 'end', { output: '{{steps.sub.n}}' })], arrows('start>sub', 'sub>end'));
    const run = await go(outer, actor);
    expect(run).toMatchObject({ status: 'WAITING', wait_kind: 'SUBFLOW' });
    const child = await WorkflowRunModel.findOne({ parent_run_id: String(run._id) }).orFail();
    expect(child).toMatchObject({ trigger: 'SUBFLOW', depth: 1 });
    await work(String(child._id));
    expect(await work(String(run._id))).toMatchObject({ status: 'SUCCEEDED', output: 7 });
  });

  it('fails with it, and goes only so deep', async () => {
    const actor = await manager();
    const inner = await workflowOf(actor, [step('end', 'end', { status: 'FAILED', message: 'Inner broke' })], arrows('start>end'));
    const outer = await workflowOf(actor, [step('sub', 'subflow', { workflow_id: String(inner._id) })], arrows('start>sub'));
    const run = await go(outer, actor);
    await work(String((await WorkflowRunModel.findOne({ parent_run_id: String(run._id) }).orFail())._id));
    expect(await work(String(run._id))).toMatchObject({ status: 'FAILED', error_code: 'SUBFLOW_FAILED', error_message: 'Inner broke' });
    expect(await go(outer, actor, { depth: 3 })).toMatchObject({ status: 'FAILED', error_code: 'TOO_DEEP' });
  });
});

describe('who may run it', () => {
  it('refuses a person without the role, and one whose role was taken away', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('a', 'tool', { tool: 'read_rows' })], arrows('start>a'));
    await expect(go(workflow, await manager(['SUPPORT_MANAGER']))).rejects.toThrow('may no longer run workflows');
    const run = await startRun({ workflowId: String(workflow._id), actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL' });
    const { UserModel } = jest.requireActual('@modules/access/user/user.model');
    await UserModel.collection.updateMany({}, { $set: { 'metadata.role_keys': [] } });
    expect(await work(String(run._id))).toMatchObject({ status: 'FAILED', error_code: 'NO_ACCESS' });
    expect(calls()).toHaveLength(0);
  });

  it('refuses a workflow that cannot run, is off, or is gone', async () => {
    const actor = await manager();
    const broken = await workflowOf(actor, [step('a', 'tool', { tool: 'nope' })], arrows('start>a'));
    await expect(go(broken, actor)).rejects.toThrow('There is no tool called nope.');
    const self = await workflowOf(actor, [step('a', 'tool', { tool: 'workflows_run_workflow' })], arrows('start>a'));
    await expect(go(self, actor)).rejects.toThrow('cannot change workflows');
    const fine = await workflowOf(actor, [step('a', 'tool', { tool: 'read_rows' })], arrows('start>a'), { status: 'DRAFT' });
    await expect(startRun({ workflowId: String(fine._id), inputs: {}, mode: 'LIVE', trigger: 'SCHEDULE' })).rejects.toThrow('not active');
    expect((await go(fine, actor)).status).toBe('SUCCEEDED');
    await WorkflowModel.updateOne({ _id: fine._id }, { $set: { status: 'PAUSED' } });
    await expect(go(fine, actor)).rejects.toThrow('paused');
    await WorkflowModel.updateOne({ _id: fine._id }, { $set: { status: 'ARCHIVED' } });
    await expect(go(fine, actor)).rejects.toThrow('archived');
    await expect(startRun({ workflowId: 'nope', actor, inputs: {}, mode: 'LIVE', trigger: 'MANUAL' })).rejects.toThrow('not there any more');
  });
});

describe('taking changes back', () => {
  it('deletes what it created, says what has no way back, and only once', async () => {
    const actor = await manager();
    answers.set('create_note', () => ({ id: 'note-1' }));
    const workflow = await workflowOf(actor, [step('note', 'tool', { tool: 'create_note', args: { text: 'a' } }), step('send', 'tool', { tool: 'send_message' })], arrows('start>note', 'note>send'), { approval_mode: 'TRUSTED' });
    const run = await go(workflow, actor);
    expect(run).toMatchObject({ status: 'SUCCEEDED', changes: 2 });
    const plans = await revertPlan(String(run._id));
    expect(plans.map((plan) => [plan.step.tool, plan.tool?.name ?? null])).toEqual([['send_message', null], ['create_note', 'delete_note']]);
    const reverted = await revertRun(String(run._id), actor);
    expect(reverted).toMatchObject({ revert_status: 'PARTIAL', reverted_by: actor.id });
    expect(calls('delete_note')[0]).toMatchObject({ id: 'note-1', mcp_confirm: true });
    expect((await stepAt(run, 'send')).revert).toMatchObject({ status: 'NOT_POSSIBLE' });
    await expect(retryRun(String(run._id), { mode: 'RETRY' })).rejects.toThrow();
  });

  it('uses the way back the step names, and keeps what did not work', async () => {
    const actor = await manager();
    answers.set('create_note', () => ({ id: 'n' }));
    answers.set('delete_note', () => new Error('Already gone'));
    const workflow = await workflowOf(actor, [step('note', 'tool', { tool: 'create_note', args: { text: 'a' }, undo_tool: 'delete_note', undo_args: { id: '{{output.id}}-{{args.text}}' } })], arrows('start>note'));
    const run = await go(workflow, actor);
    expect((await revertPlan(String(run._id)))[0].args).toEqual({ id: 'n-a' });
    expect(await revertRun(String(run._id), actor)).toMatchObject({ revert_status: 'FAILED' });
    expect((await stepAt(run, 'note')).revert).toMatchObject({ status: 'FAILED', message: 'Already gone' });
  });

  it('has nothing to take back from a run that only read', async () => {
    const actor = await manager();
    const run = await go(await workflowOf(actor, [step('a', 'tool', { tool: 'read_rows' })], arrows('start>a')), actor);
    await expect(revertRun(String(run._id), actor)).rejects.toThrow('no changes');
  });
});

describe('history', () => {
  it('runs again with the same inputs, and deletes a run with its steps', async () => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('end', 'end', { output: '{{input.city}}' })], arrows('start>end'));
    await WorkflowModel.updateOne({ _id: workflow._id }, { $set: { inputs: [{ key: 'city', label: 'City', type: 'TEXT' }] } });
    const run = await go(workflow, actor, { inputs: { city: 'Lucknow' } });
    expect(run.output).toBe('Lucknow');
    const again = await rerun(String(run._id), actor);
    expect(await work(String(again._id))).toMatchObject({ output: 'Lucknow', trigger: 'RERUN' });
    expect(await deleteRun(String(run._id))).toBe(true);
    expect(await WorkflowStepModel.countDocuments({ run_id: run._id })).toBe(0);
    const waiting = await go(await workflowOf(actor, [step('ask', 'approval', { title: 'x' })], arrows('start>ask')), actor);
    await expect(deleteRun(String(waiting._id))).rejects.toThrow('Stop the run');
    expect(await WorkflowDecisionModel.countDocuments()).toBe(0);
  });
});

it('keeps its stand-in tools in step with the engine', () => {
  expect(fakeCatalog().byName.get('delete_note')?.confirm).toBe(true);
});
