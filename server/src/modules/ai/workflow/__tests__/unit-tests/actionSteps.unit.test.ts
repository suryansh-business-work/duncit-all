/** Where the social steps and the trigger meet the engine: the gate, the checks of a drawing, trust, and what a run is started with. */
jest.mock('../../engine/toolCall', () => ({ callTool: jest.fn() }));
jest.mock('../../engine/tools', () => ({ lookupsFor: jest.fn() }));
jest.mock('../../engine/dispatch', () => ({ dispatchRun: jest.fn() }));
jest.mock('../../engine/session', () => ({ runIdentity: jest.fn() }));

import { Types } from 'mongoose';
import { varsFor, type RunContext, type StepContext } from '../../engine/context';
import { action, tool } from '../../engine/executors/duncit';
import { EXECUTORS } from '../../engine/executors';
import { runIdentity } from '../../engine/session';
import { callTool } from '../../engine/toolCall';
import { lookupsFor } from '../../engine/tools';
import type { WorkflowNode } from '../../graph/graph.types';
import { ACTION_KINDS } from '../../graph/actions';
import { validateGraph, type GraphLookups } from '../../graph/validate';
import { nodePub } from '../../graphql/workflow.mappers';
import { WorkflowModel, WorkflowVersionModel, type IWorkflow } from '../../models/workflow.model';
import { WorkflowSettingsModel } from '../../models/workflowControl.model';
import { WorkflowRunModel } from '../../models/workflowRun.model';
import { saveDrawing, trustStep } from '../../services/definitions.service';
import { rerun } from '../../services/runs.service';
import * as settings from '../../services/settings.service';

const actor = { id: 'u1', email: 'a@b.c', roles: [] };
const node = (id: string, kind: string, config: Record<string, unknown> = {}): WorkflowNode => ({ id, kind, title: id, notes: '', config, x: 1, y: 1 });
const edge = (source: string, target: string) => ({ id: `${source}>${target}`, source, source_handle: 'next', target });
const usable: GraphLookups = { tool: (name) => ({ name, refusal: null, parameters: { type: 'object' } }) };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(callTool).mockResolvedValue({ output: { id: 'b1' }, tool: { name: 'the_tool', risk: 'WRITE' }, args: { a: 1 }, changed: true, simulated: false, approvalId: 'ap1' } as never);
  jest.mocked(lookupsFor).mockResolvedValue(usable);
});
afterEach(() => jest.restoreAllMocks());

describe('running a social step', () => {
  const step = (kind: string, config: Record<string, unknown>, key = 'n1') =>
    ({ ctx: { runId: 'run1', workflow: { _id: 'w1' } }, node: node('n1', kind, config), key, vars: { event: { chat_id: '1@g.us', reply: 'START' }, steps: { ad: { id: 'b9' } } }, config }) as unknown as StepContext;

  it('goes through the gate every Duncit action passes, with its references filled in', async () => {
    const outcome = await action(step('whatsapp_send', { account_id: 'a1', to: '{{event.chat_id}}', content: 'TEXT', text: 'Hi' }));
    expect(callTool).toHaveBeenCalledWith(expect.anything(), { nodeId: 'n1', key: 'n1', name: 'openwa_message_send_text', args: { account_id: 'a1', chatId: '1@g.us', text: 'Hi' }, reason: 'n1' });
    expect(outcome).toEqual({ exit: 'next', output: { id: 'b1' }, record: { input: { tool: 'the_tool', args: { a: 1 } }, tool: 'the_tool', risk: 'WRITE', reason: 'n1', changed: true, simulated: false, approval_id: 'ap1' } });
  });

  it('what somebody wrote can never turn a pause into a start', async () => {
    await action(step('boost_switch', { action: '{{event.reply}}', boost_id: '{{steps.ad.id}}' }));
    expect(callTool).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ name: 'marketing_pause_social_boost', args: { id: 'b9' } }));
  });

  it('a post done again in the same place of a run keeps its key; another turn of a loop gets its own', async () => {
    const keyAt = async (key: string) => {
      await action(step('social_post', { account_ids: ['i'], text: 'x', publish: 'DRAFT' }, key));
      return (jest.mocked(callTool).mock.lastCall![1].args.input as { idempotency_key: string }).idempotency_key;
    };
    const first = await keyAt('each[0]/post');
    expect(first).toMatch(/^wf-run1-[0-9a-f]{16}$/);
    expect(await keyAt('each[0]/post')).toBe(first);
    expect(await keyAt('each[1]/post')).not.toBe(first);
  });

  it('gives its notes as the reason when it has no title', async () => {
    const bare = step('social_reply', { reply_on: 'COMMENT', target_id: 'c1', text: 'Thanks' });
    Object.assign(bare.node, { title: '', notes: 'Thank whoever wrote' });
    await action(bare);
    expect(callTool).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ reason: 'Thank whoever wrote' }));
  });

  it('a Duncit action still runs the tool it names, and every social step has something to run it', async () => {
    await tool(step('tool', { tool: 'crm_send', args: { to: '{{event.chat_id}}' } }));
    await tool(step('tool', { tool: 'crm_list' }));
    expect(jest.mocked(callTool).mock.calls.map(([, asked]) => [asked.name, asked.args])).toEqual([['crm_send', { to: '1@g.us' }], ['crm_list', {}]]);
    expect(ACTION_KINDS.every((kind) => EXECUTORS[kind.kind] === action)).toBe(true);
  });
});

describe('what a step reads', () => {
  it('is the event that started the run, or nothing', () => {
    const ctx = (event: unknown) => ({ run: { inputs: {}, event }, runId: 'r', workflow: { _id: 'w', name: 'n' }, results: {}, values: {} }) as unknown as RunContext;
    expect(varsFor(ctx({ text: 'Hi' })).event).toEqual({ text: 'Hi' });
    expect(varsFor(ctx(null)).event).toEqual({});
  });
});

describe('checking a drawing', () => {
  const issues = (start: Record<string, unknown>, step: WorkflowNode, inputs: object[] = [], lookups = usable) =>
    validateGraph({ nodes: [node('start', 'start', start), step], edges: [edge('start', step.id)] }, inputs as never, lookups).map((issue) => issue.message);
  const say = node('say', 'whatsapp_send', { account_id: 'a', to: 'b', content: 'TEXT', text: '{{event.text}}' });

  it('passes a social step that is filled in, and says what one leaves out or may not use', () => {
    expect(issues({}, say)).toEqual([]);
    expect(issues({}, node('say', 'whatsapp_send', { ...say.config, content: 'IMAGE' }))).toEqual(['Give the link of the file to send.']);
    expect(issues({}, say, [], { tool: () => null })).toEqual(['There is no tool called openwa_message_send_text.']);
    expect(issues({}, say, [], { tool: (name) => ({ name, refusal: 'Not yours.', parameters: { type: 'object' } }) })).toEqual(['Not yours.']);
  });

  it('a Start that listens names its WhatsApp chats and asks for nothing nobody can fill in', () => {
    const input = (over: object) => ({ key: 'city', label: 'City', type: 'TEXT', required: true, default_value: '', help: '', options: [], ...over });
    expect(issues({ starts_on: 'HAND' }, say, [input({})])).toEqual([]);
    expect(issues({ starts_on: 'WHATSAPP_MESSAGE' }, say)).toEqual(['Name at least one WhatsApp chat to listen to.']);
    expect(issues({ starts_on: 'SOCIAL_DM' }, say, [input({}), input({ key: 'k', label: '' }), input({ default_value: 'Lucknow' }), input({ required: false })])).toEqual([
      'City needs a default value: a message that starts the workflow cannot fill it in.',
      'k needs a default value: a message that starts the workflow cannot fill it in.',
    ]);
  });
});

describe('trust', () => {
  const drawn = (nodes: WorkflowNode[], over: object = {}) => {
    const workflow = new WorkflowModel({ name: 'Boost', owner_id: 'u1', nodes, edges: [], ...over }) as IWorkflow;
    jest.spyOn(workflow, 'save').mockResolvedValue(workflow);
    return workflow;
  };
  const ad = (budget: number) => node('ad', 'boost_create', { budget, budget_limit: 1000 });
  const go = node('go', 'boost_switch', { action: 'START' });
  const say = node('say', 'whatsapp_send', { content: 'TEXT' });
  const word = (node_id: string, trusted: string) => ({ node_id, tool: trusted, by: 'u1', at: new Date() });
  const words = [word('go', 'marketing_start_social_boost'), word('say', 'openwa_message_send_text')];
  const kept = (workflow: IWorkflow) => workflow.trusted_steps.map((step) => step.node_id);

  beforeEach(() => jest.spyOn(WorkflowVersionModel, 'create').mockResolvedValue([] as never));

  it('to spend covers the budget a person saw: another one asks again, and the rest stays trusted', async () => {
    const workflow = drawn([ad(500), go, say], { approval_mode: 'TRUSTED', trusted_steps: words });
    await saveDrawing(workflow, { nodes: [ad(500), go, { ...say, title: 'Tell them' }], edges: [] }, '', actor);
    expect([workflow.approval_mode, kept(workflow)]).toEqual(['TRUSTED', ['go', 'say']]);
    await saveDrawing(workflow, { nodes: [ad(900), go, say], edges: [] }, '', actor);
    expect([workflow.approval_mode, kept(workflow)]).toEqual(['RISKY', ['say']]);
  });

  it('a workflow that asks before every change goes on asking', async () => {
    const workflow = drawn([say], { approval_mode: 'ALWAYS' });
    await saveDrawing(workflow, { nodes: [ad(500), go], edges: [] }, '', actor);
    expect(workflow.approval_mode).toBe('ALWAYS');
  });

  it('goes when the step sends something else, and a step that runs nothing cannot have it', async () => {
    const workflow = drawn([say, node('join', 'merge')], { trusted_steps: [words[1]] });
    await saveDrawing(workflow, { nodes: [node('say', 'whatsapp_send', { content: 'IMAGE' }), node('join', 'merge')], edges: [] }, '', actor);
    expect(kept(workflow)).toEqual([]);
    jest.spyOn(WorkflowModel, 'findOne').mockResolvedValue(workflow as never);
    await trustStep(String(workflow._id), 'say', true, actor);
    expect(workflow.trusted_steps[0]).toMatchObject({ node_id: 'say', tool: 'openwa_message_send_image', by: 'u1' });
    await expect(trustStep(String(workflow._id), 'join', true, actor)).rejects.toThrow('Only a step that runs a Duncit tool');
    await expect(trustStep(String(workflow._id), 'gone', true, actor)).rejects.toThrow('Only a step that runs a Duncit tool');
  });

  it('the console is told which tool a step runs', () => {
    expect(nodePub(say)).toMatchObject({ tool: 'openwa_message_send_text' });
    expect(nodePub({ ...say, kind: 'merge', config: undefined as never })).toMatchObject({ tool: '', config_json: '{}' });
  });
});

describe('running again', () => {
  it('keeps what started it, and a run nobody wrote to has no event', async () => {
    const workflow = new WorkflowModel({ name: 'Answer', owner_id: 'u1', status: 'ACTIVE', concurrency: 'ALLOW', nodes: [node('start', 'start'), node('end', 'end')], edges: [edge('start', 'end')] });
    jest.spyOn(WorkflowModel, 'findOne').mockResolvedValue(workflow as never);
    jest.spyOn(settings, 'getWorkflowSettings').mockResolvedValue(new WorkflowSettingsModel({ max_runs_per_day: 10 }) as never);
    jest.spyOn(WorkflowRunModel, 'countDocuments').mockResolvedValue(0 as never);
    jest.mocked(runIdentity).mockResolvedValue(actor);
    const create = jest.spyOn(WorkflowRunModel, 'create').mockImplementation((async (given: object) => ({ _id: new Types.ObjectId(), ...given })) as never);
    const before = (event: object | null) => jest.spyOn(WorkflowRunModel, 'findById').mockResolvedValue({ workflow_id: workflow._id, inputs: {}, mode: 'LIVE', event } as never);
    const id = String(new Types.ObjectId());
    before({ text: 'Hi' });
    await rerun(id, actor);
    before(null);
    await rerun(id, actor);
    expect(create.mock.calls.map(([given]) => (given as unknown as { event: unknown }).event)).toEqual([{ text: 'Hi' }, null]);
  });
});
