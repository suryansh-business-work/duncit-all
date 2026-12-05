import { logs } from '@observability/log';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import * as engine from '../../automation.engine';
import {
  AutomationFlowModel,
  AutomationRunModel,
  type AutomationEdge,
  type AutomationNode,
  type IAutomationFlow,
  type IAutomationRun,
  type WhatsappProvider,
} from '../../automation.model';
import { inboundEmail, inboundWhatsapp, parseWhatsappInbound } from '../../automation.inbound';
import { BotEventModel } from '../../bot/bot.model';
import { noteHuman, pauseChat } from '../../bot/bot.state';

// Sends talk to AiSensy / OpenWA / the mailer; the graphs here never send, but the engine loads them.
jest.mock('../../automation.send', () => ({ sendWhatsappStep: jest.fn(), sendEmailStep: jest.fn() }));

const ASHA = '919876543210';
const RAVI = '919811111111';

const node = (id: string, kind: string, data: Record<string, unknown> = {}): AutomationNode => ({ id, kind, x: 0, y: 0, data });
const edge = (source: string, target: string, source_handle = 'next'): AutomationEdge => ({ id: `${source}-${target}`, source, source_handle, target });

const catchAll = { nodes: [node('t', 'trigger', { trigger: 'INBOUND_MESSAGE' })], edges: [] };
const keyworded = (keywords: string) => ({ nodes: [node('t', 'trigger', { trigger: 'INBOUND_MESSAGE', keywords })], edges: [] });
const asksQuestion = {
  nodes: [
    node('t', 'trigger', { trigger: 'INBOUND_MESSAGE' }),
    node('w', 'wait_for_reply', { timeout_hours: 2 }),
    node('r', 'set_variable', { name: 'answer', value: '{{message.text}}' }),
  ],
  edges: [edge('t', 'w'), edge('w', 'r', 'reply')],
};

interface BotOptions {
  name?: string;
  provider?: WhatsappProvider;
  numbers?: string[];
  test_mode?: boolean;
  test_numbers?: string[];
  takeover_hours?: number;
  status?: 'ACTIVE' | 'PAUSED' | 'DRAFT';
  graph?: { nodes: AutomationNode[]; edges: AutomationEdge[] };
}

async function bot(options: BotOptions = {}): Promise<IAutomationFlow> {
  const { graph = catchAll, name = 'Support', status = 'ACTIVE', ...settings } = options;
  return AutomationFlowModel.create({ name, channel: 'WHATSAPP', status, ...settings, ...graph });
}

const runs = () => AutomationRunModel.find().sort({ created_at: 1 }).lean<IAutomationRun[]>();
const events = () => BotEventModel.find().sort({ created_at: 1 }).lean();

describe('parseWhatsappInbound', () => {
  it('refuses something that is not an object', () => {
    expect(parseWhatsappInbound(null)).toBeNull();
    expect(parseWhatsappInbound('hello')).toBeNull();
  });

  it("reads Meta's Cloud API message, with the profile name from the contacts list", () => {
    const body = {
      entry: [{ changes: [{ value: { contacts: [{ profile: { name: 'Asha' } }], messages: [{ from: '+91 98765 43210', text: { body: '  hi there ' } }] } }] }],
    };
    expect(parseWhatsappInbound(body)).toEqual({ from: ASHA, name: 'Asha', text: 'hi there' });
  });

  it('reads the fields an AiSensy event wraps under data', () => {
    expect(parseWhatsappInbound({ data: { sender: ASHA, message: { text: { body: 'yo' } }, profile: { name: 'Ravi' } } })).toEqual({
      from: ASHA,
      name: 'Ravi',
      text: 'yo',
    });
    expect(parseWhatsappInbound({ data: { waId: ASHA, message: { text: 'plain' }, senderName: 'Sam' } })).toEqual({ from: ASHA, name: 'Sam', text: 'plain' });
  });

  it('reads a flat relay, and a data field that is not an object is ignored', () => {
    expect(parseWhatsappInbound({ phone: ASHA, message: 'flat text', userName: 'Uma' })).toEqual({ from: ASHA, name: 'Uma', text: 'flat text' });
    expect(parseWhatsappInbound({ data: 'ping', mobile: ASHA, content: 'from content' })).toEqual({ from: ASHA, name: '', text: 'from content' });
  });

  it('skips blank and null values to the next field that has one', () => {
    expect(parseWhatsappInbound({ from: '', sender: null, wa_id: ASHA, text: '', body: 'the body', name: '', user_name: 'Kiran' })).toEqual({
      from: ASHA,
      name: 'Kiran',
      text: 'the body',
    });
    expect(parseWhatsappInbound({ destination: ASHA, text: '   ', content: 'after blanks' })).toEqual({ from: ASHA, name: '', text: 'after blanks' });
  });

  it('refuses a media message with no words, and a message with no sender', () => {
    expect(parseWhatsappInbound({ from: ASHA, text: { body: { id: 'img-1' } }, message: { kind: 'image' } })).toBeNull();
    expect(parseWhatsappInbound({ text: 'who sent this?' })).toBeNull();
  });

  it('keeps at most 4000 characters of the text', () => {
    expect(parseWhatsappInbound({ from: ASHA, text: 'a'.repeat(5000) })?.text).toHaveLength(4000);
  });
});

describe('inboundWhatsapp — starting bots', () => {
  it('starts an AiSensy bot on the main number when the provider and number are not given', async () => {
    const flow = await bot();

    const outcome = await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hello' });

    expect(outcome).toEqual({ resumed: 0, started: 1 });
    const [run] = await runs();
    expect(run).toEqual(expect.objectContaining({ provider: 'AISENSY', account_key: 'default', mode: 'LIVE', deliver: true, contact_key: ASHA, trigger_text: 'hello' }));
    expect(run.contact).toEqual({ name: 'Asha', phone: ASHA, email: '' });
    const [event] = await events();
    expect(event).toEqual(
      expect.objectContaining({ provider: 'AISENSY', account_key: 'default', contact_key: ASHA, type: 'ROUTED', reason: 'STARTED', flow_id: String(flow._id), flow_name: 'Support', run_id: String(run._id), text: 'hello' })
    );
    expect((await AutomationFlowModel.findById(flow._id).lean<IAutomationFlow>())?.run_count).toBe(1);
  });

  it('starts only the bots on the provider and number the message reached', async () => {
    await bot({ name: 'On acc1', provider: 'OPENWA', numbers: ['acc1'] });
    await bot({ name: 'On acc2', provider: 'OPENWA', numbers: ['acc2'] });
    await bot({ name: 'AiSensy acc1', provider: 'AISENSY', numbers: ['acc1'] });

    const outcome = await inboundWhatsapp({ from: ASHA, name: '', text: 'hello', provider: 'OPENWA', account_key: 'acc1' });

    expect(outcome).toEqual({ resumed: 0, started: 1 });
    const [run] = await runs();
    expect(run).toEqual(expect.objectContaining({ flow_name: 'On acc1', provider: 'OPENWA', account_key: 'acc1' }));
    expect(run.contact.name).toBe(ASHA);
  });

  it('logs NO_MATCHING_BOT when no active bot is on that number', async () => {
    await bot({ provider: 'OPENWA', numbers: ['acc2'] });
    await bot({ provider: 'OPENWA', numbers: ['acc1'], status: 'PAUSED' });

    const outcome = await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hello', provider: 'OPENWA', account_key: 'acc1' });

    expect(outcome).toEqual({ resumed: 0, started: 0, ignored: 'NO_MATCHING_BOT' });
    expect(await runs()).toHaveLength(0);
    expect(await events()).toEqual([
      expect.objectContaining({ provider: 'OPENWA', account_key: 'acc1', contact_key: ASHA, type: 'IGNORED', reason: 'NO_MATCHING_BOT', text: 'hello' }),
    ]);
  });

  it('logs NO_MATCHING_BOT when bots are on the number but none of their keywords match', async () => {
    await bot({ graph: keyworded('pricing, plans') });
    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'where are you?' })).toEqual({ resumed: 0, started: 0, ignored: 'NO_MATCHING_BOT' });
    expect(await runs()).toHaveLength(0);
  });

  it('never starts a bot started by hand, or one with no trigger at all, from a message', async () => {
    await bot({ name: 'Manual', graph: { nodes: [node('t', 'trigger', { trigger: 'MANUAL' })], edges: [] } });
    await bot({ name: 'No trigger', graph: { nodes: [node('s', 'set_variable', { name: 'x', value: '1' })], edges: [] } });

    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hello' })).toEqual({ resumed: 0, started: 0, ignored: 'NO_MATCHING_BOT' });
    expect(await runs()).toHaveLength(0);
  });

  it('lets a keyworded bot outrank a catch-all on the same message', async () => {
    await bot({ name: 'Everything' });
    await bot({ name: 'Pricing', graph: keyworded('pricing') });

    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'Pricing please' })).toEqual({ resumed: 0, started: 1 });
    expect((await runs()).map((run) => run.flow_name)).toEqual(['Pricing']);

    expect(await inboundWhatsapp({ from: RAVI, name: 'Ravi', text: 'hi' })).toEqual({ resumed: 0, started: 1 });
    expect((await runs()).map((run) => run.flow_name)).toEqual(['Pricing', 'Everything']);
  });

  it('starts every catch-all on the number when no keyworded bot matches', async () => {
    await bot({ name: 'One' });
    await bot({ name: 'Two' });
    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hi' })).toEqual({ resumed: 0, started: 2 });
  });
});

describe('inboundWhatsapp — test mode', () => {
  it('answers only the test numbers while test mode is on, and logs TEST_MODE for anyone else', async () => {
    await bot({ test_mode: true, test_numbers: [RAVI] });

    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hi' })).toEqual({ resumed: 0, started: 0, ignored: 'TEST_MODE' });
    expect((await events())[0]).toEqual(expect.objectContaining({ type: 'IGNORED', reason: 'TEST_MODE', contact_key: ASHA }));

    expect(await inboundWhatsapp({ from: RAVI, name: 'Ravi', text: 'hi' })).toEqual({ resumed: 0, started: 1 });
  });

  it('still lets a live bot on the number answer someone the test bot ignores', async () => {
    await bot({ name: 'Testing', test_mode: true, test_numbers: [RAVI] });
    await bot({ name: 'Live' });
    await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hi' });
    expect((await runs()).map((run) => run.flow_name)).toEqual(['Live']);
  });
});

describe('inboundWhatsapp — takeover', () => {
  const chat = { provider: 'OPENWA' as const, account_key: 'acc1', contact_key: ASHA };
  const message = { from: ASHA, name: 'Asha', text: 'hello?', provider: 'OPENWA' as const, account_key: 'acc1' };

  it('stays quiet in a chat a person wrote in recently, and logs TAKEN_OVER', async () => {
    await bot({ provider: 'OPENWA', numbers: ['acc1'], takeover_hours: 4 });
    await noteHuman(chat, 'Typed on the phone');

    expect(await inboundWhatsapp(message)).toEqual({ resumed: 0, started: 0, ignored: 'TAKEN_OVER' });
    expect(await runs()).toHaveLength(0);
    expect((await events()).map((event) => [event.type, event.reason])).toEqual([
      ['TAKEOVER', 'PERSON_WROTE'],
      ['IGNORED', 'TAKEN_OVER'],
    ]);
  });

  it('lets a bot with a takeover of 0 answer though a person wrote', async () => {
    await bot({ name: 'Quiet', provider: 'OPENWA', numbers: ['acc1'], takeover_hours: 4 });
    await bot({ name: 'Always', provider: 'OPENWA', numbers: ['acc1'], takeover_hours: 0 });
    await noteHuman(chat, 'Typed on the phone');

    expect(await inboundWhatsapp(message)).toEqual({ resumed: 0, started: 1 });
    expect((await runs()).map((run) => run.flow_name)).toEqual(['Always']);
  });

  it('keeps every bot quiet while the chat is paused, even one that ignores people', async () => {
    await bot({ provider: 'OPENWA', numbers: ['acc1'], takeover_hours: 0 });
    await pauseChat(chat, 2, 'Handover');
    expect(await inboundWhatsapp(message)).toEqual({ resumed: 0, started: 0, ignored: 'TAKEN_OVER' });
  });
});

describe('inboundWhatsapp — opt-out keywords', () => {
  it('treats STOP as a preference change, never the start of a bot', async () => {
    await bot();

    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'STOP' })).toEqual({ resumed: 0, started: 0, ignored: 'OPT_OUT_KEYWORD' });

    expect(await runs()).toHaveLength(0);
    expect((await WaPreferenceModel.findOne({ destination: ASHA }).lean())?.opted_out).toEqual(['marketing']);
    expect((await events())[0]).toEqual(expect.objectContaining({ type: 'IGNORED', reason: 'OPT_OUT_KEYWORD', text: 'STOP' }));
  });
});

describe('inboundWhatsapp — replies to a waiting run', () => {
  const message = (text: string) => ({ from: ASHA, name: 'Asha', text, provider: 'OPENWA' as const, account_key: 'acc1' });

  async function waitingRun(): Promise<{ flow: IAutomationFlow; run: IAutomationRun }> {
    const flow = await bot({ name: 'Booking', provider: 'OPENWA', numbers: ['acc1'], graph: asksQuestion });
    await inboundWhatsapp(message('book me in'));
    const [run] = await runs();
    expect(run.status).toBe('WAITING_REPLY');
    return { flow, run };
  }

  it('hands the reply to the run waiting on it instead of starting a bot', async () => {
    const { flow, run } = await waitingRun();
    await bot({ name: 'Keyword thief', provider: 'OPENWA', numbers: ['acc1'], graph: keyworded('tuesday') });

    expect(await inboundWhatsapp(message('Tuesday works'))).toEqual({ resumed: 1, started: 0 });

    const all = await runs();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe('COMPLETED');
    expect(all[0].variables.answer).toBe('Tuesday works');
    expect((await events()).at(-1)).toEqual(
      expect.objectContaining({ type: 'ROUTED', reason: 'REPLY', flow_id: String(flow._id), flow_name: 'Booking', run_id: String(run._id), text: 'Tuesday works' })
    );
  });

  it('does not hand the reply over once a person has taken the chat, and logs TAKEN_OVER', async () => {
    const { run } = await waitingRun();
    await noteHuman({ provider: 'OPENWA', account_key: 'acc1', contact_key: ASHA }, 'From the CRM');

    expect(await inboundWhatsapp(message('Tuesday'))).toEqual({ resumed: 0, started: 0, ignored: 'TAKEN_OVER' });
    expect((await AutomationRunModel.findById(run._id).lean<IAutomationRun>())?.status).toBe('WAITING_REPLY');
  });

  it('still hands the reply over when the bot has since been deleted, with the default takeover', async () => {
    const { flow } = await waitingRun();
    await AutomationFlowModel.deleteOne({ _id: flow._id });

    expect(await inboundWhatsapp(message('Tuesday'))).toEqual({ resumed: 1, started: 0 });
    expect((await runs())[0].status).toBe('COMPLETED');
  });

  it('does not take a reply on another number for the waiting run', async () => {
    await waitingRun();
    const outcome = await inboundWhatsapp({ ...message('Tuesday'), account_key: 'acc2' });
    expect(outcome).toEqual({ resumed: 0, started: 0, ignored: 'NO_MATCHING_BOT' });
  });
});

describe('inboundWhatsapp — a bot that fails to start', () => {
  it('logs the failure for that bot, keeps going with the others, and counts only the runs that started', async () => {
    await bot({ name: 'Broken' });
    await bot({ name: 'Also broken' });
    const start = jest.spyOn(engine, 'startRun').mockRejectedValueOnce(new Error('Mongo went away')).mockRejectedValueOnce('raw failure');
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);

    expect(await inboundWhatsapp({ from: ASHA, name: 'Asha', text: 'hi' })).toEqual({ resumed: 0, started: 0 });

    expect(start).toHaveBeenCalledTimes(2);
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ provider: 'AISENSY', account_key: 'default', mode: 'LIVE', deliver: true }));
    expect(error).toHaveBeenCalledWith('automation', 'inboundWhatsapp', expect.objectContaining({ flow_id: expect.any(String) }));
    const failed = await BotEventModel.find({ type: 'SEND_FAILED' }).lean();
    expect(failed.map((event) => [event.reason, event.detail]).sort()).toEqual([
      ['START_FAILED', 'Mongo went away'],
      ['START_FAILED', 'raw failure'],
    ]);
    start.mockRestore();
    error.mockRestore();
  });
});

describe('inboundEmail', () => {
  const emailFlow = (name: string, mailbox: string, keywords = '') =>
    AutomationFlowModel.create({ name, channel: 'EMAIL', status: 'ACTIVE', nodes: [node('t', 'trigger', { trigger: 'INBOUND_EMAIL', mailbox, keywords })], edges: [] });

  it('starts the flows listening on that mailbox whose keywords the subject or text match', async () => {
    await emailFlow('Refunds', 'Hello@Duncit.com', 'refund');
    await emailFlow('Other mailbox', 'other@duncit.com');
    await emailFlow('Pricing', 'hello@duncit.com', 'pricing');

    const outcome = await inboundEmail({ mailbox: 'HELLO@duncit.com', fromEmail: 'Asha@Example.com', fromName: '', subject: 'Refund please', text: 'b'.repeat(9000) });

    expect(outcome).toEqual({ started: 1 });
    const [run] = await runs();
    expect(run).toEqual(expect.objectContaining({ flow_name: 'Refunds', channel: 'EMAIL', contact_key: 'asha@example.com', trigger_subject: 'Refund please' }));
    expect(run.contact).toEqual({ name: 'Asha@Example.com', phone: '', email: 'asha@example.com' });
    expect(run.trigger_text).toHaveLength(8000);
  });

  it('logs a flow that fails to start without failing the others', async () => {
    await emailFlow('Catch-all', 'hello@duncit.com');
    const start = jest.spyOn(engine, 'startRun').mockRejectedValueOnce(new Error('boom'));
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);

    expect(await inboundEmail({ mailbox: 'hello@duncit.com', fromEmail: 'a@b.co', fromName: 'A', subject: 'Hi', text: 'Hello' })).toEqual({ started: 1 });

    expect(error).toHaveBeenCalledWith('automation', 'inboundEmail', expect.objectContaining({ flow_id: expect.any(String) }));
    start.mockRestore();
    error.mockRestore();
  });
});
