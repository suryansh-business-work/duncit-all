/**
 * supportChatService.start → Support Slack alert. What matters: only a NEW
 * conversation is announced (with the published session and the user's first
 * message); resuming an open conversation announces nothing, so the channel
 * hears "someone wants to talk" once per chat.
 */
const announceChat = jest.fn();
const sessionFindOne = jest.fn();
const sessionCreate = jest.fn();
const sessionFindById = jest.fn();
const emitToSupportAgents = jest.fn();

jest.mock('../../supportChat.slack', () => ({ announceChat: (...a: unknown[]) => announceChat(...a) }));
jest.mock('../../supportChat.model', () => ({
  SupportChatSessionModel: {
    findOne: () => ({ sort: async () => sessionFindOne() }),
    create: (a: unknown) => sessionCreate(a),
    findById: (id: unknown) => sessionFindById(id),
  },
  SupportChatMessageModel: {},
}));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: {
    findById: () => ({
      select: async () => ({ _id: '65aa00000000000000000001', profile: { first_name: 'Asha' }, auth: { phone: { number: '9000000001', extension: '91' } } }),
    }),
  },
}));
jest.mock('../../supportChat.socket', () => ({
  emitToSupportAgents: (...a: unknown[]) => emitToSupportAgents(...a),
  emitToSupportUser: jest.fn(),
  emitToSupportSession: jest.fn(),
}));
jest.mock('../../supportChat.ai', () => ({ aiSupportReply: jest.fn(), isOpenAiConfigured: async () => false }));
jest.mock('../../supportChat.notify', () => ({ notifySupportReply: jest.fn() }));

import { Types } from 'mongoose';
import { supportChatService } from '../../supportChat.service';

const USER = '65aa00000000000000000001';
const session = (over: Record<string, unknown> = {}) => ({
  _id: new Types.ObjectId('65aa000000000000000c4a71'),
  user_id: USER,
  status: 'OPEN',
  ai_active: false,
  last_message_at: new Date('2026-12-07T10:00:00.000Z'),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  sessionCreate.mockImplementation(async () => session());
  sessionFindById.mockResolvedValue(session({ last_message_preview: 'I need help' }));
  jest.spyOn(supportChatService, 'sendMessage').mockResolvedValue({} as never);
});
afterEach(() => jest.restoreAllMocks());

describe('supportChatService.start Slack alert', () => {
  it('announces a new conversation with its first message', async () => {
    sessionFindOne.mockResolvedValue(null);
    await supportChatService.start(USER, '  I need help ');
    expect(emitToSupportAgents).toHaveBeenCalledWith('support_chat:session_new', expect.any(Object));
    expect(announceChat).toHaveBeenCalledTimes(1);
    const [pub, first] = announceChat.mock.calls[0];
    expect(pub).toEqual(expect.objectContaining({ id: '65aa000000000000000c4a71', ticket_no: 'CH-0C4A71' }));
    expect(pub.user).toEqual(expect.objectContaining({ name: 'Asha', phone: '+919000000001' }));
    expect(first).toBe('  I need help ');
  });

  it('announces a new conversation opened without a message', async () => {
    sessionFindOne.mockResolvedValue(null);
    await supportChatService.start(USER);
    expect(announceChat).toHaveBeenCalledWith(expect.objectContaining({ ticket_no: 'CH-0C4A71' }), undefined);
    expect(supportChatService.sendMessage).not.toHaveBeenCalled();
  });

  it('does not announce when an open conversation is resumed', async () => {
    sessionFindOne.mockResolvedValue(session());
    await supportChatService.start(USER, 'Another question');
    expect(sessionCreate).not.toHaveBeenCalled();
    expect(announceChat).not.toHaveBeenCalled();
  });
});
