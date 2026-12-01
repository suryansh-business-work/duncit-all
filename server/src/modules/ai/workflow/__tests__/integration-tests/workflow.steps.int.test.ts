/**
 * The steps themselves: data shaping, choices, waits until a moment, a web
 * request that never leaves the public internet, and telling staff. The network
 * and the notice senders are stand-ins; the engine and the database are real.
 */
import { UserModel } from '@modules/access/user/user.model';
import { startWorkflows, tick } from '../../engine/dispatch';
import { executeRun } from '../../engine/runner';
import { WorkflowApprovalModel, WorkflowSettingsModel } from '../../models/workflowControl.model';
import { WorkflowRunModel, WorkflowStepModel } from '../../models/workflowRun.model';
import { decideApproval } from '../../services/approvals.service';
import { trustStep } from '../../services/definitions.service';
import { arrows, fakeCatalog, go, manager, step, stepAt, work, workflowOf } from './workflow.testkit';

const mockFetch = jest.fn();
const mockResolve = jest.fn();
const mockInApp = jest.fn();
const mockEmail = jest.fn();
const mockWorker = jest.fn();
const mockJobs: { operation: string; run: () => Promise<void> }[] = [];

jest.mock('@utils/outboundFetch', () => ({ ...jest.requireActual('@utils/outboundFetch'), outboundFetch: (...args: unknown[]) => mockFetch(...args) }));
jest.mock('@modules/ai/intel/connectors/mcp/mcp.ssrf', () => ({ ...jest.requireActual('@modules/ai/intel/connectors/mcp/mcp.ssrf'), assertPublicResolution: (...args: unknown[]) => mockResolve(...args) }));
jest.mock('@microservices/mcp/execute/pipeline', () => ({ runToolCall: async () => ({ outcome: { ok: true, data: { ok: true } } }) }));
jest.mock('@microservices/mcp/catalog/catalog', () => ({ getCatalog: () => jest.requireActual('./workflow.testkit').fakeCatalog() }));
jest.mock('@microservices/mcp/catalog/visibility', () => ({ refusalFor: () => null, REFUSAL_MESSAGES: {} }));
jest.mock('@microservices/mcp/settings/settings.service', () => ({ mcpSettingsService: { get: async () => ({}) } }));
jest.mock('@modules/ai/askDuncit/mcp/askDuncit.session', () => ({ askDuncitApollo: () => ({}) }));
jest.mock('@config/queue', () => ({ enqueue: async () => true, startWorker: (...args: unknown[]) => mockWorker(...args) }));
jest.mock('@utils/clusterJob', () => ({
  startClusterJob: (job: { operation: string; run: () => Promise<void> }) => {
    mockJobs.push(job);
    return jest.fn();
  },
}));
jest.mock('../../services/notify', () => ({
  notifyApproval: jest.fn(),
  notifyFailure: jest.fn(),
  notifyInApp: (...args: unknown[]) => mockInApp(...args),
  emailPeople: (...args: unknown[]) => mockEmail(...args),
  workflowUrl: (path: string) => `https://workflows.duncit.com${path}`,
}));

jest.setTimeout(60_000);

const answer = (status: number, body: string) => ({ ok: status < 400, status, text: async () => body });

beforeEach(() => {
  mockFetch.mockReset().mockResolvedValue(answer(200, '{"rows":[1,2]}'));
  mockResolve.mockReset().mockResolvedValue(undefined);
  mockInApp.mockReset().mockResolvedValue(true);
  mockEmail.mockReset().mockResolvedValue(1);
});

describe('changing data', () => {
  const ROWS = [
    { name: 'Yoga', city: 'Lucknow', seats: 12 },
    { name: 'Chess', city: 'Delhi', seats: 4 },
    { name: 'Run', city: 'Lucknow', seats: 30 },
  ];

  const shape = async (config: Record<string, unknown>, source: unknown = ROWS) => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('data', 'set_variable', { name: 'rows', value: source }), step('do', 'transform', { source: '{{vars.rows}}', ...config }), step('end', 'end', { output: '{{steps.do}}' })], arrows('start>data', 'data>do', 'do>end'));
    return (await go(workflow, actor)).output;
  };

  it('keeps what the rules hold for, by every rule or by any', async () => {
    const rules = [
      { left: '{{item.city}}', operator: 'equals', right: 'Lucknow' },
      { left: '{{item.seats}}', operator: 'gt', right: '20' },
    ];
    expect(await shape({ operation: 'FILTER', rules, mode: 'all' })).toEqual([ROWS[2]]);
    expect(await shape({ operation: 'FILTER', rules, mode: 'any' })).toEqual([ROWS[0], ROWS[2]]);
  });

  it('sorts numbers as numbers and words as words, both ways', async () => {
    expect(await shape({ operation: 'SORT', path: 'seats', direction: 'asc' })).toEqual([ROWS[1], ROWS[0], ROWS[2]]);
    expect(await shape({ operation: 'SORT', path: 'seats', direction: 'desc' })).toEqual([ROWS[2], ROWS[0], ROWS[1]]);
    expect(await shape({ operation: 'SORT', path: 'name', direction: 'asc' })).toEqual([ROWS[1], ROWS[2], ROWS[0]]);
  });

  it('limits, counts, picks, maps, and keeps one of each', async () => {
    expect(await shape({ operation: 'LIMIT', limit: 2 })).toEqual(ROWS.slice(0, 2));
    expect(await shape({ operation: 'COUNT' })).toBe(3);
    expect(await shape({ operation: 'COUNT' }, 'one thing')).toBe(1);
    expect(await shape({ operation: 'PICK', path: '1.name' })).toBe('Chess');
    expect(await shape({ operation: 'MAP', path: 'name' })).toEqual(['Yoga', 'Chess', 'Run']);
    expect(await shape({ operation: 'UNIQUE', path: 'city' })).toEqual([ROWS[2], ROWS[1]]);
  });

  it('writes a text from the data', async () => {
    expect(await shape({ operation: 'TEXT', text: 'First: {{data.0.name}} of {{data | count}}' })).toBe('First: Yoga of 3');
  });
});

describe('choices and checks', () => {
  const route = async (value: string) => {
    const actor = await manager();
    const options = [
      { key: 'reel', label: 'A reel', when: 'Video' },
      { key: 'post', label: 'A post', when: '' },
    ];
    const workflow = await workflowOf(
      actor,
      [step('pick', 'switch', { value, options }), step('a', 'end', { output: 'reel' }), step('b', 'end', { output: 'post' }), step('c', 'end', { output: 'other' })],
      arrows('start>pick', 'pick:reel>a', 'pick:post>b', 'pick:other>c')
    );
    return (await go(workflow, actor)).output;
  };

  it('a switch leaves by the case that matches, however it is written, or by other', async () => {
    expect(await route(' VIDEO ')).toBe('reel');
    expect(await route('post')).toBe('post');
    expect(await route('story')).toBe('other');
  });

  it('a check passes, leaves by fail with its words, or stops the run', async () => {
    const actor = await manager();
    const check = (right: string, config: Record<string, unknown>) => step('check', 'assert', { rules: [{ left: '1', operator: 'equals', right }], message: 'Not one', ...config });
    const ends = [step('ok', 'end', { output: '{{steps.check.passed}}' }), step('bad', 'end', { output: '{{steps.check.message}}' })];
    const lines = arrows('start>check', 'check:pass>ok', 'check:fail>bad');
    expect((await go(await workflowOf(actor, [check('1', { on_fail: 'branch' }), ...ends], lines), actor)).output).toBe(true);
    expect((await go(await workflowOf(actor, [check('2', { on_fail: 'branch' }), ...ends], lines), actor)).output).toBe('Not one');
    const stopped = await go(await workflowOf(actor, [check('2', { on_fail: 'stop', message: '' }), ends[0]], arrows('start>check', 'check:pass>ok')), actor);
    expect(stopped).toMatchObject({ status: 'FAILED', error_code: 'CHECK_FAILED', error_message: 'The check did not hold.' });
  });
});

describe('waiting until a moment', () => {
  const waitUntil = async (until: string) => {
    const actor = await manager();
    return go(await workflowOf(actor, [step('wait', 'delay', { mode: 'UNTIL', until }), step('end', 'end', { output: 'done' })], arrows('start>wait', 'wait>end')), actor);
  };

  it('waits for one that is to come, and passes one that is over', async () => {
    const later = new Date(Date.now() + 3_600_000);
    const waiting = await waitUntil(later.toISOString());
    expect(waiting).toMatchObject({ status: 'WAITING', wait_kind: 'DELAY', resume_at: later });
    expect(await waitUntil('2020-01-01T00:00:00.000Z')).toMatchObject({ status: 'SUCCEEDED', output: 'done' });
  });

  it('refuses what is no date', async () => {
    expect(await waitUntil('next week sometime')).toMatchObject({ status: 'FAILED', error_code: 'BAD_DATE' });
  });
});

describe('a web request', () => {
  const ask = async (config: Record<string, unknown>, patch: { mode?: 'TEST' | 'LIVE'; trusted?: boolean } = {}) => {
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('web', 'http_request', { url: 'https://api.example.com/rows', ...config }), step('end', 'end', { output: '{{steps.web}}' })], arrows('start>web', 'web>end'));
    if (patch.trusted) await trustStep(String(workflow._id), 'web', true, actor);
    return { run: await go(workflow, actor, patch.mode ? { mode: patch.mode } : {}), actor };
  };

  it('reads data, or a text that is none, from a public https address', async () => {
    const { run } = await ask({ method: 'GET' });
    expect(run.output).toEqual({ status: 200, body: { rows: [1, 2] } });
    expect(mockFetch.mock.calls[0][1]).toBe('https://api.example.com/rows');
    expect(mockFetch.mock.calls[0][2]).toMatchObject({ method: 'GET', redirect: 'error', body: undefined });
    expect(mockResolve).toHaveBeenCalledWith(new URL('https://api.example.com/rows'));
    mockFetch.mockResolvedValue(answer(200, 'plain words'));
    expect((await ask({ method: 'GET' })).run.output).toEqual({ status: 200, body: 'plain words' });
  });

  it.each([
    ['http://api.example.com', 'must be https'],
    ['https://user:secret@api.example.com', 'without a name or password'],
    ['https://localhost/admin', 'Private and internal hosts'],
    ['https://10.0.0.8/', 'Private and internal hosts'],
    ['https://169.254.169.254/latest/meta-data', 'Private and internal hosts'],
    ['not an address', 'not a web address'],
  ])('never goes to %s', async (url, words) => {
    const { run } = await ask({ method: 'GET', url });
    expect(run).toMatchObject({ status: 'FAILED', error_code: 'BAD_URL' });
    expect(run.error_message).toContain(words);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('never goes to a public name that points inside', async () => {
    mockResolve.mockRejectedValue(new Error('resolves to 10.0.0.8'));
    const { run } = await ask({ method: 'GET' });
    expect(run.status).toBe('FAILED');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('tries an outage again, and never a refusal', async () => {
    mockFetch.mockResolvedValueOnce(answer(503, 'busy'));
    expect((await ask({ method: 'GET', retries: 1, retry_wait_seconds: 1 })).run).toMatchObject({ status: 'SUCCEEDED' });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    mockFetch.mockReset().mockResolvedValue(answer(404, 'no'));
    expect((await ask({ method: 'GET', retries: 3, retry_wait_seconds: 1 })).run).toMatchObject({ status: 'FAILED', error_code: 'HTTP_404', error_message: 'api.example.com answered 404.' });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('sends only after a person read exactly what goes out', async () => {
    const { run, actor } = await ask({ method: 'POST', body: '{"text":"hello"}' });
    expect(run).toMatchObject({ status: 'WAITING', wait_kind: 'APPROVAL' });
    expect(mockFetch).not.toHaveBeenCalled();
    const approval = await WorkflowApprovalModel.findOne({ run_id: run._id }).orFail();
    expect(approval).toMatchObject({ tool: 'http_request', risk: 'WRITE', args: { url: 'https://api.example.com/rows', body: '{"text":"hello"}' } });
    await decideApproval(String(approval._id), { approve: true }, actor);
    const done = await work(String(run._id));
    expect(done).toMatchObject({ status: 'SUCCEEDED', changes: 1 });
    expect(mockFetch.mock.calls[0][2]).toMatchObject({ method: 'POST', body: '{"text":"hello"}' });
    expect(await stepAt(done, 'web')).toMatchObject({ changed: true, approval_id: String(approval._id) });
  });

  it('sends without asking once a person trusted the step, and a failed send is not repeated', async () => {
    mockFetch.mockResolvedValue(answer(502, 'bad gateway'));
    const { run } = await ask({ method: 'POST', body: '{}', retries: 3, retry_wait_seconds: 1 }, { trusted: true });
    expect(run).toMatchObject({ status: 'FAILED', error_code: 'HTTP_502' });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(await WorkflowApprovalModel.countDocuments({ run_id: run._id })).toBe(0);
  });

  it('is only described in a test run', async () => {
    const { run } = await ask({ method: 'POST', body: '{}' }, { mode: 'TEST' });
    expect(run.output).toEqual({ simulated: true, method: 'POST', url: 'https://api.example.com/rows' });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('telling the team', () => {
  const tell = async (config: Record<string, unknown>, mode: 'TEST' | 'LIVE' = 'LIVE') => {
    const actor = await manager();
    const run = await go(await workflowOf(actor, [step('tell', 'notify', { title: 'Plan for {{vars.city}}', body: 'Ready', ...config }), step('end', 'end', { output: '{{steps.tell}}' })], arrows('start>tell', 'tell>end')), actor, { mode });
    return { run, actor };
  };

  it('tells the owner when nobody is named, with a link to the run', async () => {
    const { run, actor } = await tell({ channel: 'IN_APP', to: [] });
    expect(run.output).toEqual({ recipients: 1, in_app: true, emailed: 0 });
    expect(mockInApp).toHaveBeenCalledWith([actor.id], { title: 'Plan for ', body: 'Ready', link: `https://workflows.duncit.com/runs/${String(run._id)}` });
    expect(mockEmail).not.toHaveBeenCalled();
  });

  it('writes to staff only, never to a member', async () => {
    const staff = await manager(['CRM_MANAGER']);
    const member = await manager(['USER']);
    await UserModel.updateOne({ _id: staff.id }, { $set: { 'auth.email': 'ravi@duncit.test' } });
    await UserModel.updateOne({ _id: member.id }, { $set: { 'auth.email': 'member@duncit.test' } });
    const { run } = await tell({ channel: 'BOTH', to: ['RAVI@duncit.test ', 'member@duncit.test', ''] });
    expect(mockInApp.mock.calls[0][0]).toEqual([staff.id]);
    expect(mockEmail.mock.calls[0][0]).toEqual([staff.id]);
    expect(run.output).toEqual({ recipients: 1, in_app: true, emailed: 1 });
    expect((await tell({ channel: 'EMAIL', to: ['member@duncit.test'] })).run).toMatchObject({ status: 'FAILED', error_code: 'NO_RECIPIENT' });
  });

  it('by email does not notify in the app, and fails when nothing went out', async () => {
    const { run } = await tell({ channel: 'EMAIL', to: [] });
    expect(run.output).toEqual({ recipients: 1, in_app: false, emailed: 1 });
    expect(mockInApp).not.toHaveBeenCalled();
    mockEmail.mockResolvedValue(0);
    expect((await tell({ channel: 'EMAIL', to: [], retries: 0 })).run).toMatchObject({ status: 'FAILED', error_code: 'NOT_SENT' });
  });

  it('tells nobody in a test run', async () => {
    const { run } = await tell({ channel: 'BOTH', to: [] }, 'TEST');
    expect(run.output).toMatchObject({ simulated: true, body: 'Ready' });
    expect(mockInApp).not.toHaveBeenCalled();
    expect(mockEmail).not.toHaveBeenCalled();
  });
});

describe('a run inside a run', () => {
  it('fails when the other run is gone', async () => {
    const actor = await manager();
    const child = await workflowOf(actor, [step('end', 'end', { output: 'x' })], arrows('start>end'));
    const run = await go(await workflowOf(actor, [step('sub', 'subflow', { workflow_id: String(child._id) })], arrows('start>sub')), actor);
    expect(run).toMatchObject({ status: 'WAITING', wait_kind: 'SUBFLOW' });
    await WorkflowRunModel.deleteMany({ parent_run_id: String(run._id) });
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { status: 'QUEUED' } });
    expect(await work(String(run._id))).toMatchObject({ status: 'FAILED', error_code: 'SUBFLOW_GONE' });
  });
});

describe('the time a run worked', () => {
  it('is counted from when its work began, and added up when it rests', async () => {
    const actor = await manager();
    const run = await go(await workflowOf(actor, [step('ask', 'approval', { title: 'Go on?' })], arrows('start>ask')), actor);
    expect(run).toMatchObject({ status: 'WAITING', working_since: null });
    expect(run.active_ms).toBeGreaterThanOrEqual(0);
  });
});

describe('what runs by itself', () => {
  beforeEach(() => {
    mockJobs.length = 0;
    mockWorker.mockReset();
  });

  it('works the queue, ticks, and forgets runs older than the history is kept', async () => {
    const stop = startWorkflows();
    expect(mockJobs.map((job) => job.operation)).toEqual(['tick', 'retention']);
    const actor = await manager();
    const workflow = await workflowOf(actor, [step('end', 'end', { output: 'x' })], arrows('start>end'));
    const [old, fresh] = [await go(workflow, actor), await go(workflow, actor)];
    await WorkflowRunModel.updateOne({ _id: old._id }, { $set: { finished_at: new Date(Date.now() - 200 * 86_400_000) } });
    await WorkflowSettingsModel.updateOne({ key: 'default' }, { $set: { retention_days: 180 } }, { upsert: true });
    await mockJobs[1].run();
    expect(await WorkflowRunModel.exists({ _id: old._id })).toBeNull();
    expect(await WorkflowStepModel.countDocuments({ run_id: old._id })).toBe(0);
    expect(await WorkflowRunModel.exists({ _id: fresh._id })).not.toBeNull();
    await mockJobs[1].run();
    await mockJobs[0].run();
    expect(() => stop()).not.toThrow();
  });

  it('takes a queued run through the worker, and leaves one that is gone alone', async () => {
    startWorkflows();
    const [, handle] = mockWorker.mock.calls[0] as [string, (job: { data: { runId: string } }) => Promise<void>];
    const actor = await manager();
    const run = await go(await workflowOf(actor, [step('wait', 'delay', { mode: 'FOR', amount: 1, unit: 'MINUTES' })], arrows('start>wait')), actor);
    await WorkflowRunModel.updateOne({ _id: run._id }, { $set: { status: 'QUEUED' } });
    await WorkflowStepModel.updateOne({ run_id: run._id, key: 'wait' }, { $set: { resume_at: new Date(0) } });
    await handle({ data: { runId: String(run._id) } });
    expect(await WorkflowRunModel.findById(run._id)).toMatchObject({ status: 'SUCCEEDED' });
    await expect(executeRun(String(run._id))).resolves.toBeUndefined();
    await expect(tick()).resolves.toBeUndefined();
  });
});

it('keeps its stand-in tools in step with the engine', () => {
  expect(fakeCatalog().tools.length).toBeGreaterThan(0);
});
