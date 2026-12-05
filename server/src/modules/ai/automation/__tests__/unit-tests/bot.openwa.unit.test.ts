import { logs } from '@observability/log';
import { WaLeadMessageModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import { AutomationFlowModel } from '../../automation.model';
import { inboundWhatsapp } from '../../automation.inbound';
import { checkOwnMessage, ECHO_CHECK_DELAY_MS, hasBotOn, parseOpenWaMessage, routeOpenWaEvent } from '../../bot/bot.openwa';
import { chatState, noteHuman } from '../../bot/bot.state';
import { recordBotEvent } from '../../bot/bot.events';

jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/crm/whatsapp/whatsapp.model.ops', () => ({ WaLeadMessageModel: { findOne: jest.fn() } }));
jest.mock('../../automation.inbound', () => ({ inboundWhatsapp: jest.fn() }));
jest.mock('../../bot/bot.send', () => ({ BOT_SENDER_PREFIX: 'Bot · ' }));
jest.mock('../../bot/bot.state', () => ({ BOT_ECHO_MS: 30_000, chatState: jest.fn(), noteHuman: jest.fn() }));
jest.mock('../../bot/bot.events', () => ({ recordBotEvent: jest.fn() }));

const mockFindOne = WaLeadMessageModel.findOne as jest.Mock;
const mockInbound = inboundWhatsapp as jest.Mock;
const mockChatState = chatState as jest.Mock;
const mockNoteHuman = noteHuman as jest.Mock;
const mockRecord = recordBotEvent as jest.Mock;
const mockError = logs.server.error as jest.Mock;
let mockExists: jest.SpyInstance;

const CONTACT = '919811112222';
const NOW = Date.parse('2026-12-05T10:00:00.000Z');

/** findOne(...).select(...).lean() resolving to `row`. */
const storedMessage = (row: unknown) => {
  const lean = jest.fn().mockResolvedValue(row);
  const select = jest.fn().mockReturnValue({ lean });
  mockFindOne.mockReturnValue({ select });
  return select;
};

const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

beforeEach(() => {
  mockExists = jest.spyOn(AutomationFlowModel, 'exists').mockResolvedValue({ _id: 'flow-1' } as never);
  mockFindOne.mockReset();
  mockInbound.mockResolvedValue(undefined);
  mockRecord.mockResolvedValue(undefined);
  mockNoteHuman.mockResolvedValue(undefined);
  mockChatState.mockResolvedValue(null);
});

afterEach(() => {
  mockExists.mockRestore();
  jest.useRealTimers();
});

describe('parseOpenWaMessage', () => {
  it('ignores what is not a message from someone else', () => {
    expect(parseOpenWaMessage(null)).toBeNull();
    expect(parseOpenWaMessage('text')).toBeNull();
    expect(parseOpenWaMessage({ fromMe: true, from: `${CONTACT}@c.us`, body: 'Hi' })).toBeNull();
  });

  it.each([
    ['a group flag', { isGroup: true, from: `${CONTACT}@c.us` }],
    ['a status broadcast flag', { isStatusBroadcast: true, from: `${CONTACT}@c.us` }],
    ['a non-individual kind', { kind: 'group', from: `${CONTACT}@c.us` }],
    ['a group chat id', { chatId: '1203630@g.us', from: `${CONTACT}@c.us` }],
    ['a channel sender', { from: '1203630@newsletter' }],
    ['a broadcast list', { from: 'status@broadcast' }],
  ])('marks %s as group or status traffic', (_label, data) => {
    expect(parseOpenWaMessage({ body: 'Hi', ...data })).toEqual({ ignore: 'GROUP_OR_STATUS', from: '' });
  });

  it('reads a one-to-one message: sender digits, trimmed text and the best name the gateway gave', () => {
    expect(
      parseOpenWaMessage({ kind: 'individual', chatId: `${CONTACT}@c.us`, from: `+${CONTACT}@c.us`, body: '  Hi there ', contact: { pushName: ' Asha ' } })
    ).toEqual({ from: CONTACT, name: 'Asha', text: 'Hi there' });
    expect(parseOpenWaMessage({ from: `${CONTACT}@c.us`, body: 'Hi', contact: { name: 'Asha K' } })).toMatchObject({ name: 'Asha K' });
    expect(parseOpenWaMessage({ from: `${CONTACT}@c.us`, body: 'Hi', contact: { shortName: 'AK' } })).toMatchObject({ name: 'AK' });
    expect(parseOpenWaMessage({ from: `${CONTACT}@c.us`, body: 'Hi', contact: 'Asha' })).toMatchObject({ name: '' });
  });

  it('caps the text at 4000 characters', () => {
    const parsed = parseOpenWaMessage({ from: `${CONTACT}@c.us`, body: 'x'.repeat(5000) });
    expect(parsed).toMatchObject({ text: 'x'.repeat(4000) });
  });

  it('reads a privacy-id sender’s number from senderPhone, and refuses one the gateway could not resolve', () => {
    expect(parseOpenWaMessage({ from: '55512345@lid', senderPhone: `${CONTACT}@c.us`, body: 'Hi' })).toMatchObject({ from: CONTACT });
    expect(parseOpenWaMessage({ isLidSender: true, from: '55512345@c.us', senderPhone: CONTACT, body: 'Hi' })).toMatchObject({ from: CONTACT });
    expect(parseOpenWaMessage({ from: '55512345@lid', body: 'Hi' })).toEqual({ ignore: 'UNKNOWN_SENDER', from: '' });
    expect(parseOpenWaMessage({ body: 'Hi' })).toEqual({ ignore: 'UNKNOWN_SENDER', from: '' });
  });

  it('marks a message without text (a photo, a sticker) as NO_TEXT for its sender', () => {
    expect(parseOpenWaMessage({ from: `${CONTACT}@c.us`, body: '   ' })).toEqual({ ignore: 'NO_TEXT', from: CONTACT });
    expect(parseOpenWaMessage({ from: `${CONTACT}@c.us` })).toEqual({ ignore: 'NO_TEXT', from: CONTACT });
  });
});

describe('hasBotOn', () => {
  it('asks for an ACTIVE OpenWA WhatsApp bot switched on for the number', async () => {
    await expect(hasBotOn('acc-2')).resolves.toBe(true);
    expect(mockExists).toHaveBeenCalledWith({ channel: 'WHATSAPP', status: 'ACTIVE', provider: 'OPENWA', numbers: 'acc-2' });
    mockExists.mockResolvedValueOnce(null);
    await expect(hasBotOn('acc-2')).resolves.toBe(false);
  });
});

describe('checkOwnMessage', () => {
  const sent = (over: Record<string, unknown> = {}) => ({ fromMe: true, to: `${CONTACT}@c.us`, messageId: 'true_m1', ...over });
  const ref = { provider: 'OPENWA', account_key: 'acc-2', contact_key: CONTACT };

  it('ignores what the number did not send, group traffic and a message with no recipient', async () => {
    await checkOwnMessage(null, 'acc-2', NOW);
    await checkOwnMessage({ fromMe: false, to: `${CONTACT}@c.us` }, 'acc-2', NOW);
    await checkOwnMessage(sent({ isGroup: true }), 'acc-2', NOW);
    await checkOwnMessage({ fromMe: true }, 'acc-2', NOW);
    expect(mockFindOne).not.toHaveBeenCalled();
    expect(mockNoteHuman).not.toHaveBeenCalled();
  });

  it('lets a bot’s own send pass, found by its gateway id', async () => {
    const select = storedMessage({ sent_by_name: 'Bot · Front desk' });
    await checkOwnMessage(sent(), 'acc-2', NOW);
    expect(mockFindOne).toHaveBeenCalledWith({ gateway_message_id: 'true_m1' });
    expect(select).toHaveBeenCalledWith('sent_by_name');
    expect(mockNoteHuman).not.toHaveBeenCalled();
  });

  it('steps the bots back when a person sent it from the CRM', async () => {
    storedMessage({ sent_by_name: 'Ravi' });
    await checkOwnMessage(sent({ to: undefined, chatId: `${CONTACT}@c.us`, messageId: undefined, id: 'true_m2' }), 'acc-2', NOW);
    expect(mockFindOne).toHaveBeenCalledWith({ gateway_message_id: 'true_m2' });
    expect(mockChatState).not.toHaveBeenCalled();
    expect(mockNoteHuman).toHaveBeenCalledWith(ref, 'Ravi wrote from the CRM');
  });

  it('treats a stored message with no sender name as written on the phone', async () => {
    storedMessage({});
    await checkOwnMessage(sent(), 'acc-2', NOW);
    expect(mockChatState).not.toHaveBeenCalled();
    expect(mockNoteHuman).toHaveBeenCalledWith(ref, 'Someone wrote from the phone');
  });

  it('reads an unknown message right after a bot send as the bot’s echo', async () => {
    storedMessage(null);
    mockChatState.mockResolvedValueOnce({ bot_at: new Date(NOW - 29_000) });
    await checkOwnMessage(sent(), 'acc-2', NOW);
    expect(mockChatState).toHaveBeenCalledWith(ref);
    expect(mockNoteHuman).not.toHaveBeenCalled();
  });

  it('reads an unknown message long after a bot send, or with none, as a person on the phone', async () => {
    storedMessage(null);
    mockChatState.mockResolvedValueOnce({ bot_at: new Date(NOW - 30_000) });
    await checkOwnMessage(sent(), 'acc-2', NOW);
    mockChatState.mockResolvedValueOnce({ bot_at: null });
    await checkOwnMessage(sent(), 'acc-2', NOW);
    expect(mockNoteHuman).toHaveBeenCalledTimes(2);
    expect(mockNoteHuman).toHaveBeenLastCalledWith(ref, 'Someone wrote from the phone');
  });

  it('skips the lookup when the message has no id', async () => {
    await checkOwnMessage(sent({ messageId: '' }), 'acc-2', NOW);
    expect(mockFindOne).not.toHaveBeenCalled();
    expect(mockChatState).toHaveBeenCalledWith(ref);
    expect(mockNoteHuman).toHaveBeenCalledWith(ref, 'Someone wrote from the phone');
  });

  it('uses the current time when none is given', async () => {
    mockChatState.mockResolvedValueOnce({ bot_at: new Date() });
    await checkOwnMessage(sent({ messageId: '' }), 'acc-2');
    expect(mockNoteHuman).not.toHaveBeenCalled();
  });
});

describe('routeOpenWaEvent', () => {
  const received = { from: `${CONTACT}@c.us`, body: 'Price?', contact: { pushName: 'Asha' } };

  it('does nothing without an account or for other events', async () => {
    await routeOpenWaEvent('message.received', received, null);
    await routeOpenWaEvent('session.status', received, 'acc-2');
    expect(mockExists).not.toHaveBeenCalled();
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('does nothing on a number no bot is switched on for', async () => {
    mockExists.mockResolvedValueOnce(null);
    await routeOpenWaEvent('message.received', received, 'acc-2');
    expect(mockInbound).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('hands a person’s message to the bots on that number', async () => {
    await routeOpenWaEvent('message.received', received, 'acc-2');
    expect(mockInbound).toHaveBeenCalledWith({ from: CONTACT, name: 'Asha', text: 'Price?', provider: 'OPENWA', account_key: 'acc-2' });
  });

  it('logs an ignored message with its reason, but not group traffic or the number’s own message', async () => {
    await routeOpenWaEvent('message.received', { from: `${CONTACT}@c.us` }, 'acc-2');
    expect(mockRecord).toHaveBeenCalledWith({
      provider: 'OPENWA',
      account_key: 'acc-2',
      contact_key: CONTACT,
      type: 'IGNORED',
      reason: 'NO_TEXT',
    });
    mockRecord.mockClear();
    await routeOpenWaEvent('message.received', { isGroup: true, from: `${CONTACT}@c.us`, body: 'Hi' }, 'acc-2');
    await routeOpenWaEvent('message.received', { fromMe: true, from: `${CONTACT}@c.us`, body: 'Hi' }, 'acc-2');
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockInbound).not.toHaveBeenCalled();
  });

  it('checks the number’s own message only after the echo delay', async () => {
    jest.useFakeTimers();
    storedMessage({ sent_by_name: 'Ravi' });
    await routeOpenWaEvent('message.sent', { fromMe: true, to: `${CONTACT}@c.us`, messageId: 'true_m1' }, 'acc-2');
    await jest.advanceTimersByTimeAsync(ECHO_CHECK_DELAY_MS - 1);
    expect(mockFindOne).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await flush();
    expect(mockNoteHuman).toHaveBeenCalledWith({ provider: 'OPENWA', account_key: 'acc-2', contact_key: CONTACT }, 'Ravi wrote from the CRM');
  });

  it('logs a failed delayed check instead of throwing', async () => {
    jest.useFakeTimers();
    const error = new Error('db down');
    mockFindOne.mockImplementation(() => {
      throw error;
    });
    await routeOpenWaEvent('message.sent', { fromMe: true, to: `${CONTACT}@c.us`, messageId: 'true_m1' }, 'acc-2');
    await jest.advanceTimersByTimeAsync(ECHO_CHECK_DELAY_MS);
    await flush();
    expect(mockError).toHaveBeenCalledWith('whatsapp-bot', 'ownMessage', { error, account: 'acc-2' });
    expect(mockNoteHuman).not.toHaveBeenCalled();
  });

  it('never throws when the bot lookup fails: it logs the event', async () => {
    const error = new Error('mongo down');
    mockExists.mockRejectedValueOnce(error);
    await expect(routeOpenWaEvent('message.received', received, 'acc-2')).resolves.toBeUndefined();
    expect(mockError).toHaveBeenCalledWith('whatsapp-bot', 'openwaEvent', { error, event: 'message.received', account: 'acc-2' });
  });
});
