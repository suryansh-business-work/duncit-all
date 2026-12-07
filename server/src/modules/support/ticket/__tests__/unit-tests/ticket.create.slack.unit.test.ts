/**
 * ticketService.createTicket (in-app) → Support Slack alert. What matters: the
 * saved ticket is announced with the raiser's account name and phone (an app
 * ticket has no guest fields), alongside the agents' socket event; a ticket
 * refused by validation is never written or announced.
 */
const announceTicket = jest.fn();
const ticketCreate = jest.fn();
const emitToSupportAgents = jest.fn();

jest.mock('../../ticket.slack', () => ({ announceTicket: (...a: unknown[]) => announceTicket(...a) }));
jest.mock('../../ticket.model', () => ({ TicketModel: { create: (a: unknown) => ticketCreate(a) } }));
const user = {
  _id: '65aa00000000000000000001',
  profile: { first_name: 'Asha', last_name: 'K' },
  auth: { email: 'asha@x.com', phone: { number: '9000000001', extension: '91' } },
};
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { findById: () => ({ select: () => Object.assign(Promise.resolve(user), { lean: async () => user }) }) },
}));
jest.mock('@modules/access/user/user.display', () => ({
  displayFrom: () => ({ name: 'Asha K', photo: null }),
  userDisplayMap: async () => new Map(),
  userDisplayOf: async () => ({ name: 'Asha K' }),
}));
jest.mock('@microservices/chat/support/supportChat.socket', () => ({
  emitToSupportAgents: (...a: unknown[]) => emitToSupportAgents(...a),
  emitToSupportUser: jest.fn(),
}));
jest.mock('@services/notify/notify.service', () => ({ notifyEvent: async () => null }));

import { Types } from 'mongoose';
import { ticketService } from '../../ticket.service';

const USER = '65aa00000000000000000001';

beforeEach(() => {
  jest.clearAllMocks();
  ticketCreate.mockImplementation(async (fields: Record<string, unknown>) => ({
    _id: new Types.ObjectId('65aa0000000000000000f00d'),
    created_at: new Date('2026-12-07T10:00:00.000Z'),
    ...fields,
    messages: (fields.messages as Record<string, unknown>[]).map((m) => ({ _id: new Types.ObjectId(), ...m })),
  }));
});

describe('ticketService.createTicket Slack alert', () => {
  it('announces the saved ticket with the raiser name and phone', async () => {
    const pub = await ticketService.createTicket(USER, { subject: 'App crash', body_text: 'It closes', category: 'TECHNICAL' });
    expect(emitToSupportAgents).toHaveBeenCalledWith('ticket:new', pub);
    expect(announceTicket).toHaveBeenCalledTimes(1);
    const [doc, who] = announceTicket.mock.calls[0];
    expect(doc).toEqual(expect.objectContaining({ subject: 'App crash', category: 'TECHNICAL', priority: 'MEDIUM' }));
    expect(String(doc._id)).toBe(pub.id);
    expect(who).toEqual({ name: 'Asha K', phone: '+919000000001' });
  });

  it('announces nothing when the subject is missing', async () => {
    await expect(ticketService.createTicket(USER, { subject: ' ', body_text: 'x' })).rejects.toThrow('Subject is required');
    expect(ticketCreate).not.toHaveBeenCalled();
    expect(announceTicket).not.toHaveBeenCalled();
  });
});
