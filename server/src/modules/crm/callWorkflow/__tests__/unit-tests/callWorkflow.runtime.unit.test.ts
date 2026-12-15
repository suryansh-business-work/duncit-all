/**
 * The AI's four tools on a live call. The model picks the workflow and the
 * branches; the server checks each step (a known workflow, a node of it, an
 * allow-listed source, an action node, once per call) and writes it to the
 * call's timeline. A bad step is refused in words, never thrown.
 */
jest.mock('../../callWorkflow.service', () => ({
  ...jest.requireActual('../../callWorkflow.service'),
  callWorkflowService: { activeForCall: jest.fn() },
}));
jest.mock('../../callWorkflow.data', () => ({ readSource: jest.fn(), readSources: jest.fn() }));
jest.mock('../../callWorkflow.actions', () => ({ runCallAction: jest.fn() }));
jest.mock('@modules/crm/call/events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({ communicationLogService: { get: jest.fn() } }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

import { callEventService } from '@modules/crm/call/events/callEvent.service';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { callWorkflowService, type PublicCallWorkflow } from '../../callWorkflow.service';
import { readSource, readSources } from '../../callWorkflow.data';
import { runCallAction } from '../../callWorkflow.actions';
import { CallWorkflowSession, workflowContextForLog, type CallWorkflowContext } from '../../callWorkflow.runtime';
import type { CallWorkflowNode } from '../../callWorkflow.graph';

const LOG = '65f0000000000000000000aa';
const ctx: CallWorkflowContext = { log_id: LOG, provider: 'VOBIZ', entity_type: 'VENUE_LEAD', lead_id: '65f0000000000000000000cd', agent_id: '65f0000000000000000000ab' };
const n = (id: string, type: CallWorkflowNode['type'], data: CallWorkflowNode['data'] = {}): CallWorkflowNode => ({ id, type, position: { x: 0, y: 0 }, data });

const workflow = (over: Partial<PublicCallWorkflow> = {}): PublicCallWorkflow => ({
  id: 'wf1',
  name: 'Venue follow up',
  description: '',
  entry_conditions: 'The venue asked for a callback',
  is_active: true,
  created_by: null,
  updated_by: null,
  created_at: null,
  updated_at: null,
  graph: {
    nodes: [n('s', 'start'), n('q', 'ask', { text: 'Free this weekend?' }), n('d', 'data', { source: 'previous_calls' }), n('won', 'action', { action: 'set_lead_stage', stage: 'Won' }), n('bye', 'end')],
    edges: [
      { id: '1', source: 's', target: 'q', data: {} },
      { id: '2', source: 'q', target: 'won', data: { condition: 'yes' } },
      { id: '3', source: 'q', target: 'bye', data: { condition: 'no' } },
      { id: '4', source: 'won', target: 'd', data: {} },
    ],
  },
  ...over,
});

const record = callEventService.record as jest.Mock;
const lastEvent = () => record.mock.calls.at(-1)?.[0];
const session = (workflows = [workflow()]) => new CallWorkflowSession(ctx, workflows, [{ source: 'lead_profile', value: { found: true, name: 'Asha Hall' } }]);
const call = (s: CallWorkflowSession, name: string, args: unknown) => s.handle(name, JSON.stringify(args));

beforeEach(() => {
  jest.clearAllMocks();
  (readSources as jest.Mock).mockImplementation(async (sources: string[]) => sources.map((source) => ({ source, value: { found: true } })));
});

describe('CallWorkflowSession.load', () => {
  it('is null when no workflow is active, so the call runs as before', async () => {
    (callWorkflowService.activeForCall as jest.Mock).mockResolvedValue([]);
    expect(await CallWorkflowSession.load(ctx)).toBeNull();
    expect(readSources).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('reads the lead and every source a data node uses, and logs what the AI was offered', async () => {
    (callWorkflowService.activeForCall as jest.Mock).mockResolvedValue([workflow()]);
    const loaded = await CallWorkflowSession.load(ctx);
    expect(readSources).toHaveBeenCalledWith(['lead_profile', 'previous_calls'], ctx);
    expect(lastEvent()).toEqual({
      log_id: LOG,
      provider: 'VOBIZ',
      mode: 'AI',
      kind: 'WORKFLOW',
      level: 'INFO',
      message: '1 dynamic workflow(s) offered: Venue follow up',
      data: { workflow_ids: ['wf1'] },
    });
    expect(loaded?.instructions()).toContain('call enter_workflow');
    expect(loaded?.instructions(false)).toContain('You cannot run actions on this line');
    expect(loaded?.tools().map((t) => t.function.name)).toEqual(['enter_workflow', 'goto_node', 'read_data', 'run_action']);
  });
});

describe('enter_workflow and goto_node', () => {
  it('enters a workflow at its start and moves along a branch', async () => {
    const s = session();
    expect(await call(s, 'enter_workflow', { workflow_id: 'wf1' })).toEqual({ ok: true, workflow_id: 'wf1', node_id: 's', next: [{ node_id: 'q', when: '' }] });
    expect(lastEvent()).toMatchObject({ message: 'Entered workflow "Venue follow up"', data: { workflow_id: 'wf1', node_id: 's' } });
    expect(await call(s, 'goto_node', { node_id: 'q', reason: 'they picked up' })).toEqual({
      ok: true,
      node_id: 'q',
      type: 'ask',
      step: 'ask "Free this weekend?"',
      next: [
        { node_id: 'won', when: 'yes' },
        { node_id: 'bye', when: 'no' },
      ],
    });
    expect(lastEvent()).toMatchObject({ message: 'Moved to q (ask): they picked up', data: { from: 's', node_id: 'q', via_branch: true } });
  });

  it('lets the AI jump to another node when the person changes topic, and records that it was a jump', async () => {
    const s = session();
    await call(s, 'enter_workflow', { workflow_id: 'wf1' });
    await call(s, 'goto_node', { node_id: 'bye' });
    expect(lastEvent()).toMatchObject({ message: 'Moved to bye (end)', data: { via_branch: false, reason: '' } });
  });

  it('refuses an unknown workflow, a move before entering, and a node the workflow does not have', async () => {
    const s = session();
    expect(await call(s, 'goto_node', { node_id: 'q', reason: 'x' })).toEqual({ ok: false, error: 'Call enter_workflow first' });
    expect(lastEvent()).toMatchObject({ level: 'WARN', message: 'Call enter_workflow first' });
    expect(await call(s, 'enter_workflow', { workflow_id: 'other' })).toEqual({ ok: false, error: 'No active workflow has the id other' });
    await call(s, 'enter_workflow', { workflow_id: 'wf1' });
    expect(await call(s, 'goto_node', { node_id: 'zz', reason: 'x' })).toEqual({ ok: false, error: 'Workflow "Venue follow up" has no node zz' });
  });

  it('enters a stored workflow with no start node at no node, without crashing', async () => {
    const broken = workflow({ graph: { nodes: [n('a', 'say', { text: 'hi' })], edges: [] } });
    expect(await call(session([broken]), 'enter_workflow', { workflow_id: 'wf1' })).toEqual({ ok: true, workflow_id: 'wf1', node_id: '', next: [] });
  });
});

describe('read_data', () => {
  it('reads one allow-listed source fresh, and refuses any other', async () => {
    (readSource as jest.Mock).mockResolvedValue({ found: true, calls: [] });
    const s = session();
    expect(await call(s, 'read_data', { source: 'previous_calls' })).toEqual({ ok: true, source: 'previous_calls', value: { found: true, calls: [] } });
    expect(readSource).toHaveBeenCalledWith('previous_calls', ctx);
    expect(lastEvent()).toMatchObject({ message: 'Read previous_calls', data: { source: 'previous_calls' } });
    const refused = await call(s, 'read_data', { source: 'bank_details' });
    expect(refused.ok).toBe(false);
    expect(String(refused.error)).toContain('read_data: source');
  });
});

describe('run_action', () => {
  it('runs an action node of the workflow once per call and logs it', async () => {
    (runCallAction as jest.Mock).mockResolvedValue({ ok: true, detail: 'Lead stage is now Won' });
    const s = session();
    await call(s, 'enter_workflow', { workflow_id: 'wf1' });
    expect(await call(s, 'run_action', { node_id: 'won', note: 'Booked' })).toEqual({ ok: true, detail: 'Lead stage is now Won' });
    expect(runCallAction).toHaveBeenCalledWith({ action: 'set_lead_stage', stage: 'Won' }, { node_id: 'won', note: 'Booked' }, ctx);
    expect(lastEvent()).toMatchObject({ level: 'INFO', message: 'Ran set_lead_stage: Lead stage is now Won', data: { node_id: 'won', action: 'set_lead_stage', ok: true } });
    expect(await call(s, 'run_action', { node_id: 'won' })).toEqual({ ok: true, detail: 'Already done on this call' });
    expect(runCallAction).toHaveBeenCalledTimes(1);
  });

  it('logs a refused action as a warning and lets the AI try again', async () => {
    (runCallAction as jest.Mock).mockResolvedValueOnce({ ok: false, error: 'A lead only moves forward' }).mockResolvedValueOnce({ ok: true, detail: 'ok' });
    const s = session();
    await call(s, 'enter_workflow', { workflow_id: 'wf1' });
    expect(await call(s, 'run_action', { node_id: 'won' })).toEqual({ ok: false, error: 'A lead only moves forward' });
    expect(lastEvent()).toMatchObject({ level: 'WARN', message: 'Could not run set_lead_stage: A lead only moves forward' });
    expect((await call(s, 'run_action', { node_id: 'won' })).ok).toBe(true);
  });

  it('runs nothing outside an entered workflow or on a node that is not an action', async () => {
    const s = session();
    expect(await call(s, 'run_action', { node_id: 'won' })).toEqual({ ok: false, error: 'won is not an action node of the workflow you are in' });
    await call(s, 'enter_workflow', { workflow_id: 'wf1' });
    expect((await call(s, 'run_action', { node_id: 'q' })).ok).toBe(false);
    expect(runCallAction).not.toHaveBeenCalled();
  });

  it('turns a failure inside a tool into a refusal and a server warning', async () => {
    (runCallAction as jest.Mock).mockRejectedValue(new Error('db down'));
    const s = session();
    await call(s, 'enter_workflow', { workflow_id: 'wf1' });
    expect(await call(s, 'run_action', { node_id: 'won' })).toEqual({ ok: false, error: 'run_action failed' });
    expect(logs.server.warn).toHaveBeenCalledWith('crm', 'call-workflow', expect.objectContaining({ log_id: LOG, tool: 'run_action' }));
  });
});

describe('bad tool calls', () => {
  it('refuses an unknown tool, arguments that are not JSON, and missing arguments', async () => {
    const s = session();
    expect(await s.handle('delete_lead', '{}')).toEqual({ ok: false, error: 'Unknown tool delete_lead' });
    expect(await s.handle('toString', '{}')).toEqual({ ok: false, error: 'Unknown tool toString' });
    expect((await s.handle('enter_workflow', 'not json')).ok).toBe(false);
    expect((await s.handle('enter_workflow', '')).error).toContain('workflow_id');
  });
});

describe('answer', () => {
  it('answers each tool call of a round, in order, as tool messages', async () => {
    const s = session();
    const messages = await s.answer([
      { id: 'c1', name: 'enter_workflow', arguments: '{"workflow_id":"wf1"}' },
      { id: 'c2', name: 'goto_node', arguments: '{"node_id":"q","reason":"hello"}' },
    ]);
    expect(messages.map((m) => [m.role, m.tool_call_id])).toEqual([
      ['tool', 'c1'],
      ['tool', 'c2'],
    ]);
    expect(JSON.parse(String(messages[1].content))).toMatchObject({ ok: true, node_id: 'q' });
  });
});

describe('workflowContextForLog', () => {
  const log = { entity_type: 'VENUE_LEAD', entity_id: ctx.lead_id, created_by: ctx.agent_id };

  it('gives the tool-free instructions for a turn-by-turn call', async () => {
    (communicationLogService.get as jest.Mock).mockResolvedValue(log);
    (callWorkflowService.activeForCall as jest.Mock).mockResolvedValue([workflow()]);
    const text = await workflowContextForLog(LOG, 'TWILIO');
    expect(text).toContain('You cannot run actions on this line');
    expect(lastEvent()).toMatchObject({ provider: 'TWILIO' });
    expect(readSources).toHaveBeenCalledWith(['lead_profile', 'previous_calls'], { log_id: LOG, provider: 'TWILIO', entity_type: 'VENUE_LEAD', lead_id: ctx.lead_id, agent_id: ctx.agent_id });
  });

  it('is empty with no log, no active workflow, or a failure — the call goes on', async () => {
    (communicationLogService.get as jest.Mock).mockResolvedValueOnce(null);
    expect(await workflowContextForLog(LOG, 'TWILIO')).toBe('');
    (communicationLogService.get as jest.Mock).mockResolvedValue({ ...log, created_by: null });
    (callWorkflowService.activeForCall as jest.Mock).mockResolvedValueOnce([]);
    expect(await workflowContextForLog(LOG, 'TWILIO')).toBe('');
    (callWorkflowService.activeForCall as jest.Mock).mockRejectedValueOnce(new Error('db down'));
    expect(await workflowContextForLog(LOG, 'TWILIO')).toBe('');
    expect(logs.server.warn).toHaveBeenCalledWith('crm', 'call-workflow', expect.objectContaining({ log_id: LOG }));
  });
});
