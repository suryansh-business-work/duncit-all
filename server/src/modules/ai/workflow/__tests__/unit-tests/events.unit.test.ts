/** Workflows that messages and comments start: who hears what, and what holds them back. The database is a stand-in. */
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { WorkflowModel } from '../../models/workflow.model';
import { WorkflowRunModel } from '../../models/workflowRun.model';
import { hears, startOnEvent, startOnWhatsapp, whatsappEvent, type WorkflowEvent } from '../../services/events.service';
import { startRun } from '../../services/runs.service';
import { getWorkflowSettings } from '../../services/settings.service';

jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../services/runs.service', () => ({ startRun: jest.fn() }));
jest.mock('../../services/settings.service', () => ({ getWorkflowSettings: jest.fn() }));

const NOW = new Date('2026-12-27T10:30:00Z');
const GROUP = '1203@g.us';
const event = (over: Partial<WorkflowEvent> = {}): WorkflowEvent => ({ source: 'WHATSAPP_MESSAGE', id: 'm1', account_id: 'a1', chat_id: GROUP, platform: 'WHATSAPP', author_id: '91@c.us', author_name: 'Nikhil', text: 'I am IN for Sunday', at: NOW.toISOString(), ...over });
const listener = (id: string, config: object) => ({ _id: id, nodes: [{ id: 'start', kind: 'start', config }] });
const whatsapp = { starts_on: 'WHATSAPP_MESSAGE', chats: [GROUP], max_per_hour: 5 };

let find: jest.SpyInstance;
let count: jest.SpyInstance;
const listening = (...rows: object[]) => find.mockReturnValue({ select: () => ({ lean: async () => rows }) } as never);

beforeEach(() => {
  jest.clearAllMocks();
  find = jest.spyOn(WorkflowModel, 'find');
  count = jest.spyOn(WorkflowRunModel, 'countDocuments').mockResolvedValue(0 as never);
  jest.mocked(startRun).mockReset().mockResolvedValue({} as never);
  jest.mocked(getWorkflowSettings).mockResolvedValue({ max_runs_per_day: 500 } as never);
});
afterEach(() => jest.restoreAllMocks());

describe('who hears an event', () => {
  it('only a Start that listens for it, on that account, in that chat, with one of its words', () => {
    expect(hears(whatsapp, event())).toBe(true);
    expect(hears({}, event())).toBe(false);
    expect(hears({ ...whatsapp, accounts: ['other'] }, event())).toBe(false);
    expect(hears({ ...whatsapp, accounts: ['A1'] }, event())).toBe(true);
    expect(hears({ ...whatsapp, keywords: [' in ', ''] }, event())).toBe(true);
    expect(hears({ ...whatsapp, keywords: ['refund'] }, event())).toBe(false);
  });

  it('WhatsApp is never heard where nobody named the chat; a comment needs none', () => {
    expect(hears({ ...whatsapp, chats: [] }, event())).toBe(false);
    expect(hears(whatsapp, event({ chat_id: 'family@g.us' }))).toBe(false);
    expect(hears({ starts_on: 'SOCIAL_COMMENT' }, event({ source: 'SOCIAL_COMMENT', chat_id: '' }))).toBe(true);
  });
});

describe('starting', () => {
  it('starts each workflow that hears it with the event, its text cut to what a run keeps', async () => {
    listening(listener('w1', whatsapp), listener('w2', { ...whatsapp, chats: ['x@g.us'] }), { _id: 'w3', nodes: [] });
    expect(await startOnEvent(event({ text: 'x'.repeat(5_000) }), NOW)).toBe(1);
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ status: 'ACTIVE', deleted_at: null }));
    expect(startRun).toHaveBeenCalledTimes(1);
    const [started] = jest.mocked(startRun).mock.calls[0];
    expect(started).toMatchObject({ workflowId: 'w1', trigger: 'EVENT', mode: 'LIVE', inputs: {}, event: { id: 'm1', chat_id: GROUP } });
    expect((started.event as { text: string }).text).toHaveLength(4_000);
  });

  it('passes over a workflow past its runs an hour, however high that was set', async () => {
    listening(listener('w1', { ...whatsapp, max_per_hour: 900 }));
    count.mockResolvedValueOnce(60 as never);
    expect(await startOnEvent(event(), NOW)).toBe(0);
    expect(count).toHaveBeenCalledWith({ workflow_id: 'w1', trigger: 'EVENT', created_at: { $gte: new Date('2026-12-27T09:30:00Z') } });
    listening(listener('w1', { ...whatsapp, max_per_hour: undefined }));
    count.mockResolvedValueOnce(1 as never);
    expect(await startOnEvent(event(), NOW)).toBe(0);
    expect(startRun).not.toHaveBeenCalled();
    expect(logs.server.warn).toHaveBeenCalledTimes(2);
  });

  it('keeps half of the runs of a day for schedules and people', async () => {
    listening(listener('w1', whatsapp));
    count.mockResolvedValueOnce(0 as never).mockResolvedValueOnce(250 as never);
    expect(await startOnEvent(event())).toBe(0);
    count.mockResolvedValueOnce(0 as never).mockResolvedValueOnce(249 as never);
    expect(await startOnEvent(event())).toBe(1);
  });

  it('a refusal or a fault of one workflow is written down and never stops the next', async () => {
    listening(listener('w1', whatsapp), listener('w2', whatsapp), listener('w3', whatsapp));
    jest.mocked(startRun).mockRejectedValueOnce(new GraphQLError('A run of this workflow is still going')).mockRejectedValueOnce(new Error('boom'));
    expect(await startOnEvent(event(), NOW)).toBe(1);
    expect(logs.server.warn).toHaveBeenCalledWith('workflow', 'event', expect.objectContaining({ workflow: 'w1', msg: 'A run of this workflow is still going' }));
    expect(logs.server.error).toHaveBeenCalledWith('workflow', 'event', expect.objectContaining({ workflow: 'w2' }));
  });

  it('never throws at whoever delivered it', async () => {
    find.mockImplementation(() => {
      throw new Error('no database');
    });
    expect(await startOnEvent(event(), NOW)).toBe(0);
    expect(logs.server.error).toHaveBeenCalledWith('workflow', 'event', expect.objectContaining({ source: 'WHATSAPP_MESSAGE' }));
  });
});

describe('a WhatsApp delivery', () => {
  const data = { id: 'm9', from: GROUP, chatId: GROUP, author: '91@c.us', body: 'Hello', timestamp: 1_798_000_000, fromMe: false, contact: { pushName: 'Ankush' } };

  it('is read into an event: from a group, or from a person with less to say', () => {
    expect(whatsappEvent('message.received', data, 'a1')).toEqual({
      source: 'WHATSAPP_MESSAGE',
      id: 'm9',
      account_id: 'a1',
      chat_id: GROUP,
      platform: 'WHATSAPP',
      author_id: '91@c.us',
      author_name: 'Ankush',
      text: 'Hello',
      at: new Date(1_798_000_000_000).toISOString(),
    });
    jest.useFakeTimers().setSystemTime(NOW);
    expect(whatsappEvent('message.received', { id: 'm1', from: '91@c.us', body: 'Hi', contact: { name: 'Asha' } }, 'a1')).toMatchObject({ chat_id: '91@c.us', author_id: '91@c.us', author_name: 'Asha', at: NOW.toISOString() });
    jest.useRealTimers();
    expect(whatsappEvent('message.received', { id: 'm1', from: '91@c.us', body: 'Hi' }, 'a1')).toMatchObject({ author_name: '' });
  });

  it.each([
    ['another event', 'message.ack', data, 'a1'],
    ['an account nobody linked', 'message.received', data, null],
    ['no data', 'message.received', null, 'a1'],
    ['our own message, so a workflow never answers itself', 'message.received', { ...data, fromMe: true }, 'a1'],
    ['a status', 'message.received', { ...data, isStatusBroadcast: true }, 'a1'],
    ['a message without words', 'message.received', { ...data, body: ' ' }, 'a1'],
  ])('is passed over: %s', async (_why, name, given, account) => {
    expect(whatsappEvent(name, given, account)).toBeNull();
    expect(await startOnWhatsapp(name, given, account)).toBe(0);
    expect(find).not.toHaveBeenCalled();
  });

  it('starts what listens to that chat', async () => {
    listening(listener('w1', whatsapp));
    expect(await startOnWhatsapp('message.received', data, 'a1')).toBe(1);
  });
});
