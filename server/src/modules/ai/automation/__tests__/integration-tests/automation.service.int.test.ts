import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { WaConnectionModel } from '@modules/crm/whatsapp/whatsapp.model';
import {
  AutomationFlowModel,
  AutomationRunModel,
  type AutomationChannel,
  type AutomationFlowStatus,
  type IAutomationFlow,
  type IAutomationRun,
  type WhatsappProvider,
} from '../../automation.model';
import { automationService, toPubFlow, toPubRun, type GraphInput, type SaveFlowInput } from '../../automation.service';

// Sends talk to AiSensy / OpenWA / the mailer; these graphs never send, but the engine loads them.
jest.mock('../../automation.send', () => ({ sendWhatsappStep: jest.fn(), sendEmailStep: jest.fn() }));

const ASHA = '919876543210';

type NodeInput = NonNullable<GraphInput['nodes']>[number];
const nodeIn = (id: string, kind: string, data: Record<string, unknown>, x = 0, y = 0): NodeInput => ({ id, kind, x, y, data: JSON.stringify(data) });
const edgeIn = (source: string, target: string, source_handle = 'next') => ({ id: `${source}-${target}`, source, source_handle, target });

const runnable: GraphInput = { nodes: [nodeIn('t', 'trigger', { trigger: 'INBOUND_MESSAGE' })], edges: [] };
const broken: GraphInput = { nodes: [nodeIn('t', 'trigger', { trigger: 'NOPE' })], edges: [] };
/** Manual start, then a question: the reply sets {{answer}}, silence sets it to "none". */
const question: GraphInput = {
  nodes: [
    nodeIn('t', 'trigger', { trigger: 'MANUAL' }),
    nodeIn('w', 'wait_for_reply', { timeout_hours: 2 }),
    nodeIn('r', 'set_variable', { name: 'answer', value: '{{message.text}}' }),
    nodeIn('o', 'set_variable', { name: 'answer', value: 'none' }),
  ],
  edges: [edgeIn('t', 'w'), edgeIn('w', 'r', 'reply'), edgeIn('w', 'o', 'timeout')],
};
const emailRunnable: GraphInput = { nodes: [nodeIn('t', 'trigger', { trigger: 'MANUAL' })], edges: [] };

const save = (input: Partial<SaveFlowInput>, actor = 'asha@duncit.com') =>
  automationService.save({ name: 'Support', channel: 'WHATSAPP', ...runnable, ...input }, actor);

async function flowWith(over: { provider?: WhatsappProvider; numbers?: string[]; status?: AutomationFlowStatus; channel?: AutomationChannel; graph?: GraphInput; test_mode?: boolean; test_numbers?: string[] } = {}) {
  const { graph = runnable, status, ...input } = over;
  const flow = await save({ ...graph, ...input });
  if (!status || status === 'DRAFT') return flow;
  await AutomationFlowModel.updateOne({ _id: flow._id }, { $set: { status } });
  return (await AutomationFlowModel.findById(flow._id)) as IAutomationFlow;
}

async function errorOf(promise: unknown): Promise<GraphQLError> {
  const error = await Promise.resolve(promise).then(
    () => null,
    (caught: unknown) => caught
  );
  expect(error).toBeInstanceOf(GraphQLError);
  return error as GraphQLError;
}

async function expectError(promise: unknown, code: string, message: string | RegExp): Promise<GraphQLError> {
  const error = await errorOf(promise);
  expect(error.extensions.code).toBe(code);
  expect(error.message).toMatch(message);
  return error;
}

/** The contact a run stored, as plain fields (the run is a live document). */
const contactOf = (run: IAutomationRun) => ({ name: run.contact.name, phone: run.contact.phone, email: run.contact.email });
const reload = (id: unknown) => AutomationFlowModel.findById(id).lean<IAutomationFlow>();
const missingId = () => String(new Types.ObjectId());

beforeEach(async () => {
  await WaConnectionModel.insertMany([{ key: 'acc1' }, { key: 'acc2' }]);
});

describe('list', () => {
  beforeEach(async () => {
    const at = (day: number) => new Date(`2026-12-0${day}T00:00:00.000Z`);
    await AutomationFlowModel.collection.insertMany([
      { name: 'AiSensy', channel: 'WHATSAPP', provider: 'AISENSY', status: 'DRAFT', nodes: [], edges: [], updated_at: at(1) },
      { name: 'Legacy', channel: 'WHATSAPP', provider: null, status: 'DRAFT', nodes: [], edges: [], updated_at: at(4) },
      { name: 'OpenWA', channel: 'WHATSAPP', provider: 'OPENWA', status: 'DRAFT', nodes: [], edges: [], updated_at: at(3) },
      { name: 'Mailer', channel: 'EMAIL', status: 'DRAFT', nodes: [], edges: [], updated_at: at(2) },
    ]);
  });

  it("lists a channel's flows, most recently changed first", async () => {
    expect((await automationService.list('WHATSAPP')).map((flow) => flow.name)).toEqual(['Legacy', 'OpenWA', 'AiSensy']);
  });

  it('lists one provider: AiSensy includes the bots saved before providers existed', async () => {
    expect((await automationService.list('WHATSAPP', 'AISENSY')).map((flow) => flow.name)).toEqual(['Legacy', 'AiSensy']);
    expect((await automationService.list('WHATSAPP', 'OPENWA')).map((flow) => flow.name)).toEqual(['OpenWA']);
  });

  it('ignores the provider for email flows', async () => {
    expect((await automationService.list('EMAIL', 'OPENWA')).map((flow) => flow.name)).toEqual(['Mailer']);
  });
});

describe('get', () => {
  it('is null for an id that is not one, and the flow otherwise', async () => {
    expect(automationService.get('nope')).toBeNull();
    const flow = await save({});
    expect((await automationService.get(String(flow._id)))?.name).toBe('Support');
    expect(await automationService.get(missingId())).toBeNull();
  });
});

describe('save — checks', () => {
  it('wants a known channel, a name and a known provider', async () => {
    await expectError(save({ channel: 'SMS' as AutomationChannel }), 'BAD_USER_INPUT', 'Pick a channel');
    await expectError(save({ name: '   ' }), 'BAD_USER_INPUT', 'Give the flow a name');
    await expectError(save({ provider: 'TWILIO' as WhatsappProvider }), 'BAD_USER_INPUT', 'Pick AiSensy or OpenWA');
    expect(await AutomationFlowModel.countDocuments()).toBe(0);
  });

  it('refuses invalid bot settings and saves nothing', async () => {
    await expectError(save({ provider: 'OPENWA', numbers: ['ghost'] }), 'BAD_USER_INPUT', /No linked OpenWA number "ghost"/);
    await expectError(save({ takeover_hours: 500 }), 'BAD_USER_INPUT', /Takeover lasts a whole number of hours/);
    expect(await AutomationFlowModel.countDocuments()).toBe(0);
  });

  it('refuses to update a flow that does not exist', async () => {
    await expectError(save({ id: 'nope' }), 'NOT_FOUND', 'Flow not found');
    await expectError(save({ id: missingId() }), 'NOT_FOUND', 'Flow not found');
  });
});

describe('save — create', () => {
  it('creates a WhatsApp bot as a draft with its bot settings', async () => {
    const flow = await save(
      {
        name: `  ${'N'.repeat(90)}`,
        description: 'd'.repeat(400),
        provider: 'OPENWA',
        numbers: ['acc1', 'acc2'],
        test_mode: true,
        test_numbers: ['+447700900123'],
        takeover_hours: 2,
        nodes: [nodeIn('t', 'trigger', { trigger: 'INBOUND_MESSAGE' }, 10, 20)],
      },
      'ravi@duncit.com'
    );

    const stored = await reload(flow._id);
    expect(stored).toEqual(
      expect.objectContaining({
        name: 'N'.repeat(80),
        description: 'd'.repeat(300),
        channel: 'WHATSAPP',
        status: 'DRAFT',
        provider: 'OPENWA',
        numbers: ['acc1', 'acc2'],
        test_mode: true,
        test_numbers: ['447700900123'],
        takeover_hours: 2,
        created_by: 'ravi@duncit.com',
        updated_by: 'ravi@duncit.com',
      })
    );
    expect(stored?.nodes).toEqual([{ id: 't', kind: 'trigger', x: 10, y: 20, data: { trigger: 'INBOUND_MESSAGE' } }]);
  });

  it('creates an email flow without any bot settings, unchecked', async () => {
    const flow = await save({ channel: 'EMAIL', ...emailRunnable, numbers: ['ghost'], takeover_hours: 500 });
    const stored = await reload(flow._id);
    expect(stored).toEqual(expect.objectContaining({ channel: 'EMAIL', status: 'DRAFT', numbers: [] }));
  });
});

describe('save — update', () => {
  it('refuses to change the channel or the provider', async () => {
    const flow = await save({ provider: 'OPENWA', numbers: ['acc1'] });
    await expectError(save({ id: String(flow._id), channel: 'EMAIL' }), 'BAD_USER_INPUT', 'A flow cannot change channel');
    await expectError(save({ id: String(flow._id), provider: 'AISENSY' }), 'BAD_USER_INPUT', 'A bot cannot change provider — duplicate it instead');
    expect((await reload(flow._id))?.provider).toBe('OPENWA');
  });

  it('keeps the provider when the input repeats it or leaves it out, and keeps settings left out', async () => {
    const flow = await save({ provider: 'OPENWA', numbers: ['acc1'], takeover_hours: 6 });

    await save({ id: String(flow._id), provider: 'OPENWA', name: 'Renamed' }, 'ravi');
    await save({ id: String(flow._id), description: 'Now with a description' }, 'uma');

    const stored = await reload(flow._id);
    expect(stored).toEqual(
      expect.objectContaining({ name: 'Support', description: 'Now with a description', provider: 'OPENWA', numbers: ['acc1'], takeover_hours: 6, updated_by: 'uma' })
    );
  });

  it('keeps an active bot active while it stays runnable', async () => {
    const flow = await flowWith({ status: 'ACTIVE' });
    const saved = await save({ id: String(flow._id), name: 'Still fine' });
    expect(saved.status).toBe('ACTIVE');
  });

  it('pauses an active bot whose graph stops being runnable', async () => {
    const flow = await flowWith({ status: 'ACTIVE' });
    const saved = await save({ id: String(flow._id), ...broken });
    expect(saved.status).toBe('PAUSED');
    expect((await reload(flow._id))?.status).toBe('PAUSED');
  });

  it('pauses an active bot whose settings stop it answering anywhere', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1'], status: 'ACTIVE' });
    expect((await save({ id: String(flow._id), numbers: [] })).status).toBe('PAUSED');

    const tester = await flowWith({ status: 'ACTIVE' });
    expect((await save({ id: String(tester._id), test_mode: true })).status).toBe('PAUSED');
  });

  it('leaves a draft a draft however broken it is saved', async () => {
    const flow = await flowWith();
    expect((await save({ id: String(flow._id), ...broken })).status).toBe('DRAFT');
  });

  it('pauses an active email flow whose graph breaks', async () => {
    const flow = await flowWith({ channel: 'EMAIL', graph: emailRunnable, status: 'ACTIVE' });
    expect((await save({ id: String(flow._id), channel: 'EMAIL', ...emailRunnable })).status).toBe('ACTIVE');
    expect((await save({ id: String(flow._id), channel: 'EMAIL', nodes: [] })).status).toBe('PAUSED');
  });
});

describe('setStatus', () => {
  it('refuses an unknown status and a flow that does not exist', async () => {
    const flow = await flowWith();
    await expectError(automationService.setStatus(String(flow._id), 'LIVE' as AutomationFlowStatus, 'asha'), 'BAD_USER_INPUT', 'Unknown status');
    await expectError(automationService.setStatus(missingId(), 'ACTIVE', 'asha'), 'NOT_FOUND', 'Flow not found');
  });

  it('switches a runnable bot on', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1'] });
    const saved = await automationService.setStatus(String(flow._id), 'ACTIVE', 'ravi');
    expect(saved.status).toBe('ACTIVE');
    expect((await reload(flow._id))?.updated_by).toBe('ravi');
  });

  it('refuses to switch on a broken graph, naming every fix', async () => {
    const flow = await flowWith({ graph: broken });
    const error = await expectError(automationService.setStatus(String(flow._id), 'ACTIVE', 'asha'), 'BAD_USER_INPUT', 'The flow is not ready: Pick what starts the flow');
    expect(error.extensions.issues).toEqual([{ node_id: 't', message: 'Pick what starts the flow' }]);
    expect((await reload(flow._id))?.status).toBe('DRAFT');
  });

  it("refuses to switch on a bot its own settings stop, adding them to the graph's issues", async () => {
    const flow = await flowWith({ provider: 'OPENWA', graph: broken });
    const error = await expectError(
      automationService.setStatus(String(flow._id), 'ACTIVE', 'asha'),
      'BAD_USER_INPUT',
      'The flow is not ready: Pick what starts the flow; Switch the bot on for at least one number'
    );
    expect(error.extensions.issues).toHaveLength(2);
  });

  it('pauses a broken flow without checking it', async () => {
    const flow = await flowWith({ graph: broken });
    expect((await automationService.setStatus(String(flow._id), 'PAUSED', 'asha')).status).toBe('PAUSED');
  });
});

describe('remove', () => {
  it('deletes the flow and its runs, leaving other flows and runs alone', async () => {
    const flow = await flowWith({ graph: question });
    const other = await flowWith({ graph: question });
    await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...question });
    await automationService.startTest({ flow_id: String(other._id), contact: { name: 'Asha', phone: ASHA }, ...question });

    expect(await automationService.remove(String(flow._id))).toBe(true);

    expect(await reload(flow._id)).toBeNull();
    expect(await AutomationRunModel.countDocuments({ flow_id: flow._id })).toBe(0);
    expect(await AutomationRunModel.countDocuments({ flow_id: other._id })).toBe(1);
    await expectError(automationService.remove(String(flow._id)), 'NOT_FOUND', 'Flow not found');
  });
});

describe('duplicate', () => {
  it('copies a bot as a draft with its graph and bot settings', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1'], test_mode: true, test_numbers: [ASHA], status: 'ACTIVE' });

    const copy = await automationService.duplicate(String(flow._id), 'ravi');

    expect(String(copy._id)).not.toBe(String(flow._id));
    const stored = await reload(copy._id);
    expect(stored).toEqual(
      expect.objectContaining({
        name: 'Support (copy)',
        channel: 'WHATSAPP',
        status: 'DRAFT',
        provider: 'OPENWA',
        numbers: ['acc1'],
        test_mode: true,
        test_numbers: [ASHA],
        takeover_hours: 4,
        created_by: 'ravi',
        updated_by: 'ravi',
      })
    );
    expect(stored?.nodes).toEqual([{ id: 't', kind: 'trigger', x: 0, y: 0, data: { trigger: 'INBOUND_MESSAGE' } }]);
  });

  it('copies a bot saved before bot settings as an AiSensy bot with nothing set', async () => {
    const { insertedId } = await AutomationFlowModel.collection.insertOne({
      name: 'Legacy',
      channel: 'WHATSAPP',
      provider: null,
      numbers: null,
      test_mode: null,
      test_numbers: null,
      status: 'ACTIVE',
      nodes: [],
      edges: [],
    });
    const copy = await automationService.duplicate(String(insertedId), 'ravi');
    expect(await reload(copy._id)).toEqual(expect.objectContaining({ provider: 'AISENSY', numbers: [], test_mode: false, test_numbers: [] }));
  });

  it('copies an email flow without bot settings and keeps the name to 80 characters', async () => {
    const flow = await flowWith({ channel: 'EMAIL', graph: emailRunnable });
    await AutomationFlowModel.updateOne({ _id: flow._id }, { $set: { name: 'E'.repeat(78) } });
    const copy = await automationService.duplicate(String(flow._id), 'ravi');
    expect(copy.name).toBe(`${'E'.repeat(78)} (`);
    expect(copy.channel).toBe('EMAIL');
  });
});

describe('toPubFlow', () => {
  it('returns the flow with each node as JSON and every issue, graph and bot alike', async () => {
    const flow = await flowWith({ provider: 'OPENWA', graph: broken });
    const pub = toPubFlow(flow);
    expect(pub).toEqual(
      expect.objectContaining({
        id: String(flow._id),
        name: 'Support',
        description: '',
        channel: 'WHATSAPP',
        provider: 'OPENWA',
        numbers: [],
        test_mode: false,
        test_numbers: [],
        takeover_hours: 4,
        status: 'DRAFT',
        nodes: [{ id: 't', kind: 'trigger', x: 0, y: 0, data: '{"trigger":"NOPE"}' }],
        edges: [],
        trigger: 'NOPE',
        issues: [
          { node_id: 't', message: 'Pick what starts the flow' },
          { node_id: null, message: 'Switch the bot on for at least one number' },
        ],
        run_count: 0,
        last_run_at: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      })
    );
  });

  it('reads a flow saved before bot settings as an AiSensy bot with nothing set', async () => {
    const { insertedId } = await AutomationFlowModel.collection.insertOne({
      name: 'Legacy',
      channel: 'WHATSAPP',
      provider: null,
      numbers: null,
      test_mode: null,
      test_numbers: null,
      takeover_hours: null,
      status: 'DRAFT',
      nodes: [{ id: 'x', kind: 'retired_step', x: 0, y: 0, data: null }],
      edges: [{ id: 'e', source: 'x', source_handle: 'next', target: 'x' }],
      last_run_at: new Date('2026-12-01T00:00:00.000Z'),
    });
    const pub = toPubFlow((await AutomationFlowModel.findById(insertedId)) as IAutomationFlow);
    expect(pub).toEqual(
      expect.objectContaining({
        provider: 'AISENSY',
        numbers: [],
        test_mode: false,
        test_numbers: [],
        takeover_hours: 0,
        trigger: '',
        last_run_at: '2026-12-01T00:00:00.000Z',
        created_at: null,
      })
    );
    expect(pub.nodes[0].data).toBe('{}');
    expect(pub.edges).toEqual([{ id: 'e', source: 'x', source_handle: 'next', target: 'x' }]);
    expect(pub.issues.map((issue) => issue.message)).toEqual(['A flow has exactly one trigger', 'This step is not available on an AiSensy bot']);
  });
});

describe('toPubRun', () => {
  async function waitingPub() {
    const flow = await flowWith({ graph: question });
    const run = await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, text: 'hi', ...question });
    return { flow, run, pub: toPubRun(run) };
  }

  it('returns a WhatsApp run with its provider, number, dates and variables', async () => {
    const { flow, run, pub } = await waitingPub();

    expect(pub).toEqual(
      expect.objectContaining({
        id: String(run._id),
        flow_id: String(flow._id),
        flow_name: 'Support',
        channel: 'WHATSAPP',
        provider: 'AISENSY',
        account_key: 'default',
        mode: 'TEST',
        deliver: false,
        status: 'WAITING_REPLY',
        trigger_text: 'hi',
        current_node_id: 'w',
        finished_at: null,
        resume_at: null,
        wait_until: expect.any(String),
        started_at: expect.any(String),
      })
    );
    expect(JSON.parse(pub.variables_json)).toEqual(expect.objectContaining({ message: { text: 'hi', subject: '' } }));
    expect(pub.steps.map((step) => typeof step.at)).toEqual(['string', 'string']);
    expect(pub.messages.map((message) => typeof message.at)).toEqual(['string']);
  });

  // A hydrated run's steps are subdocuments: spread as they are, they would lose every field.
  it('returns every step and message with its own fields', async () => {
    const { pub } = await waitingPub();
    expect(pub.steps.map((step) => [step.node_id, step.status, typeof step.at])).toEqual([
      ['t', 'OK', 'string'],
      ['w', 'WAITING', 'string'],
    ]);
    expect(pub.messages.map((message) => [message.direction, message.text, typeof message.at])).toEqual([['IN', 'hi', 'string']]);
  });

  it('shows a WhatsApp run with no number as the default number, and an email run with neither', async () => {
    const flowId = new Types.ObjectId();
    const base = { flow_id: flowId, flow_name: 'X', mode: 'LIVE', status: 'COMPLETED', steps: [], messages: [], started_at: null, variables: null };
    const { insertedIds } = await AutomationRunModel.collection.insertMany([
      { ...base, channel: 'WHATSAPP', provider: null, account_key: '' },
      { ...base, channel: 'EMAIL', account_key: '' },
      { ...base, channel: 'WHATSAPP', provider: 'OPENWA', account_key: 'acc1' },
    ]);
    const [legacy, email, openwa] = await Promise.all(
      Object.values(insertedIds).map(async (id) => toPubRun((await AutomationRunModel.findById(id)) as IAutomationRun))
    );

    expect(legacy).toEqual(expect.objectContaining({ provider: 'AISENSY', account_key: 'default', variables_json: '{}', started_at: null }));
    expect(email).toEqual(expect.objectContaining({ provider: null, account_key: '' }));
    expect(openwa).toEqual(expect.objectContaining({ provider: 'OPENWA', account_key: 'acc1' }));
  });
});

describe('runs and run', () => {
  it('lists a flow’s runs newest first, by mode, within the limit', async () => {
    const flowId = new Types.ObjectId();
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 0, minute));
    await AutomationRunModel.collection.insertMany([
      { flow_id: flowId, channel: 'WHATSAPP', mode: 'TEST', status: 'COMPLETED', created_at: at(1) },
      { flow_id: flowId, channel: 'WHATSAPP', mode: 'LIVE', status: 'COMPLETED', created_at: at(2) },
      { flow_id: flowId, channel: 'WHATSAPP', mode: 'TEST', status: 'COMPLETED', created_at: at(3) },
      { flow_id: new Types.ObjectId(), channel: 'WHATSAPP', mode: 'TEST', status: 'COMPLETED', created_at: at(4) },
    ]);

    expect(automationService.runs('nope', null, null)).toEqual([]);
    const all = await automationService.runs(String(flowId), null, null);
    expect(all.map((run) => run.created_at.toISOString())).toEqual([at(3), at(2), at(1)].map((date) => date.toISOString()));
    expect((await automationService.runs(String(flowId), 'TEST', undefined)).map((run) => run.mode)).toEqual(['TEST', 'TEST']);
    expect(await automationService.runs(String(flowId), null, 0)).toHaveLength(1);
  });

  it('returns at most 200 runs however many are asked for', async () => {
    const flowId = new Types.ObjectId();
    await AutomationRunModel.collection.insertMany(Array.from({ length: 205 }, () => ({ flow_id: flowId, channel: 'WHATSAPP', mode: 'LIVE', status: 'COMPLETED' })));
    expect(await automationService.runs(String(flowId), null, 1000)).toHaveLength(200);
  });

  it('reads one run, or null for an id that is not one', async () => {
    expect(automationService.run('nope')).toBeNull();
    const flow = await flowWith({ graph: question });
    const run = await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...question });
    expect(String((await automationService.run(String(run._id)))?._id)).toBe(String(run._id));
    expect(await automationService.run(missingId())).toBeNull();
  });
});

describe('cancel', () => {
  it('cancels a run that has not finished, and leaves a finished one as it was', async () => {
    const flow = await flowWith({ graph: question });
    const waiting = await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...question });

    const cancelled = await automationService.cancel(String(waiting._id));
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.finished_at).toBeInstanceOf(Date);

    const again = await automationService.cancel(String(waiting._id));
    expect(again.status).toBe('CANCELLED');
    expect(again.finished_at?.getTime()).toBe(cancelled.finished_at?.getTime());

    const done = await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...emailRunnable });
    expect((await automationService.cancel(String(done._id))).status).toBe('COMPLETED');
  });

  it('refuses a run that does not exist', async () => {
    await expectError(automationService.cancel('nope'), 'NOT_FOUND', 'Run not found');
    await expectError(automationService.cancel(missingId()), 'NOT_FOUND', 'Run not found');
  });
});

describe('startTest', () => {
  it('walks the graph as drawn, unsaved, through the bot’s first number, previewing sends', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1', 'acc2'] });

    const run = await automationService.startTest({
      flow_id: String(flow._id),
      contact: { name: '  Asha  ', phone: `+${ASHA}` },
      text: 't'.repeat(5000),
      subject: 's'.repeat(400),
      ...question,
    });

    expect(run).toEqual(expect.objectContaining({ mode: 'TEST', deliver: false, status: 'WAITING_REPLY', provider: 'OPENWA', account_key: 'acc1' }));
    expect(contactOf(run)).toEqual({ name: 'Asha', phone: ASHA, email: '' });
    expect(run.trigger_text).toHaveLength(4000);
    expect(run.trigger_subject).toHaveLength(300);
    expect((await reload(flow._id))?.nodes).toHaveLength(1);
  });

  it('talks through the number asked for, if the provider has it, and delivers when asked', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1'] });
    const run = await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, account_key: 'acc2', deliver: true, ...question });
    expect(run).toEqual(expect.objectContaining({ account_key: 'acc2', deliver: true }));

    await expectError(
      automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, account_key: 'acc9', ...question }),
      'BAD_USER_INPUT',
      /No linked OpenWA number "acc9"/
    );
  });

  it('tests a bot not yet switched on for any number through the default number', async () => {
    const flow = await flowWith({ provider: 'OPENWA' });
    const run = await automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...question });
    expect(run.account_key).toBe('default');
  });

  it('refuses a graph that cannot run, and a flow that does not exist', async () => {
    const flow = await flowWith();
    await expectError(automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...broken }), 'BAD_USER_INPUT', /The flow is not ready/);
    await expectError(automationService.startTest({ flow_id: missingId(), contact: { name: 'Asha', phone: ASHA }, ...question }), 'NOT_FOUND', 'Flow not found');
    expect(await AutomationRunModel.countDocuments()).toBe(0);
  });

  it('checks the contact for the channel', async () => {
    const bot = await flowWith();
    await expectError(automationService.startTest({ flow_id: String(bot._id), contact: { name: ' ' }, ...question }), 'BAD_USER_INPUT', 'Give the contact a name');
    await expectError(
      automationService.startTest({ flow_id: String(bot._id), contact: { name: 'Asha', phone: '911234567890' }, ...question }),
      'BAD_USER_INPUT',
      'Enter the WhatsApp number as digits with its country code'
    );

    const mailer = await flowWith({ channel: 'EMAIL', graph: emailRunnable });
    await expectError(
      automationService.startTest({ flow_id: String(mailer._id), contact: { name: 'Asha', email: 'not-an-email' }, ...emailRunnable }),
      'BAD_USER_INPUT',
      'Enter a valid email address'
    );
    const run = await automationService.startTest({ flow_id: String(mailer._id), contact: { name: 'Asha', email: 'Asha@Example.COM' }, ...emailRunnable });
    expect(contactOf(run)).toEqual({ name: 'Asha', phone: '', email: 'asha@example.com' });
    expect(run.status).toBe('COMPLETED');
  });
});

describe('resumeTest', () => {
  async function waitingTest(): Promise<IAutomationRun> {
    const flow = await flowWith({ graph: question });
    return automationService.startTest({ flow_id: String(flow._id), contact: { name: 'Asha', phone: ASHA }, ...question });
  }

  it('drives a waiting test run with a reply', async () => {
    const run = await waitingTest();
    const resumed = await automationService.resumeTest({ run_id: String(run._id), text: '  Tuesday  ' });
    expect(resumed.status).toBe('COMPLETED');
    expect(resumed.variables.answer).toBe('Tuesday');
  });

  it('takes the no-reply exit when the window is closed by hand', async () => {
    const run = await waitingTest();
    const resumed = await automationService.resumeTest({ run_id: String(run._id), timed_out: true });
    expect(resumed.status).toBe('COMPLETED');
    expect(resumed.variables.answer).toBe('none');
    expect(resumed.messages.map((message) => message.text)).toContain('No reply in time — took the No reply exit');
  });

  it('wants a reply to send', async () => {
    const run = await waitingTest();
    await expectError(automationService.resumeTest({ run_id: String(run._id), text: '   ' }), 'BAD_USER_INPUT', 'Type a reply');
    await expectError(automationService.resumeTest({ run_id: String(run._id) }), 'BAD_USER_INPUT', 'Type a reply');
  });

  it('drives only test runs that are waiting for a reply', async () => {
    const run = await waitingTest();
    await AutomationRunModel.updateOne({ _id: run._id }, { $set: { mode: 'LIVE' } });
    await expectError(automationService.resumeTest({ run_id: String(run._id), text: 'hi' }), 'BAD_USER_INPUT', 'Only a test run can be driven from the test window');

    const done = await waitingTest();
    await automationService.resumeTest({ run_id: String(done._id), text: 'hi' });
    await expectError(automationService.resumeTest({ run_id: String(done._id), text: 'again' }), 'BAD_USER_INPUT', 'This run is not waiting for a reply');

    await expectError(automationService.resumeTest({ run_id: missingId(), text: 'hi' }), 'NOT_FOUND', 'Run not found');
  });
});

describe('startLive', () => {
  it('starts a live run through the bot’s first number and counts it', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1'], graph: question });

    const run = await automationService.startLive(String(flow._id), { name: 'Asha', phone: ASHA }, 'hello', null);

    expect(run).toEqual(expect.objectContaining({ mode: 'LIVE', deliver: true, provider: 'OPENWA', account_key: 'acc1', status: 'WAITING_REPLY', trigger_text: 'hello' }));
    expect((await reload(flow._id))?.run_count).toBe(1);
  });

  it('talks through the number asked for, and starts with no text', async () => {
    const flow = await flowWith({ provider: 'OPENWA', numbers: ['acc1'], graph: question });
    const run = await automationService.startLive(String(flow._id), { name: 'Asha', phone: ASHA }, undefined, 'acc2');
    expect(run.account_key).toBe('acc2');
    expect(run.trigger_text).toBe('');
  });

  it('refuses a bot its own settings stop, and a graph that cannot run', async () => {
    const nowhere = await flowWith({ provider: 'OPENWA', graph: question });
    await expectError(
      automationService.startLive(String(nowhere._id), { name: 'Asha', phone: ASHA }, 'hi'),
      'BAD_USER_INPUT',
      'The flow is not ready: Switch the bot on for at least one number'
    );
    const brokenFlow = await flowWith({ graph: broken });
    await expectError(automationService.startLive(String(brokenFlow._id), { name: 'Asha', phone: ASHA }, 'hi'), 'BAD_USER_INPUT', /Pick what starts the flow/);
    expect(await AutomationRunModel.countDocuments()).toBe(0);
  });

  it('starts an email flow for an email contact, with no number', async () => {
    const flow = await flowWith({ channel: 'EMAIL', graph: emailRunnable });
    const run = await automationService.startLive(String(flow._id), { name: 'Asha', email: 'asha@example.com' }, 'hi');
    expect(run).toEqual(expect.objectContaining({ channel: 'EMAIL', mode: 'LIVE', status: 'COMPLETED' }));
    expect(run.contact.email).toBe('asha@example.com');
  });
});
