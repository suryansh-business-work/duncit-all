/**
 * Website-contact and pet-store tickets → Support Slack alert. What matters:
 * every door a ticket comes in by announces the SAVED ticket (so its id, source
 * and guest fields are the stored ones); the store passes the shopper's phone,
 * which the ticket itself does not keep as a field; a store message refused by
 * validation is never written or announced.
 */
const announceTicket = jest.fn();
const ticketCreate = jest.fn();
const findAccount = jest.fn();

jest.mock('../../ticket.slack', () => ({
  announceTicket: (...a: unknown[]) => announceTicket(...a),
}));
jest.mock('../../ticket.model', () => ({ TicketModel: { create: (a: unknown) => ticketCreate(a) } }));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { findOne: () => ({ select: () => ({ lean: async () => findAccount() }) }) },
}));

import { Types } from 'mongoose';
import { ticketFromContact } from '../../ticket.fromContact';
import { ticketFromStore } from '../../ticket.fromStore';

const TICKET_ID = new Types.ObjectId('65aa0000000000000000cafe');

beforeEach(() => {
  jest.clearAllMocks();
  findAccount.mockReturnValue(null);
  ticketCreate.mockImplementation(async (fields: Record<string, unknown>) => ({ _id: TICKET_ID, ...fields }));
});

describe('ticketFromContact', () => {
  it('announces the saved website ticket', async () => {
    const id = await ticketFromContact({ name: 'Visitor', email: 'v@x.com', subject: 'Partnership', message: 'Hello', attachments: [] });
    expect(id).toBe(TICKET_ID);
    expect(announceTicket).toHaveBeenCalledTimes(1);
    expect(announceTicket.mock.calls[0]).toEqual([
      expect.objectContaining({ _id: TICKET_ID, source: 'WEBSITE', guest_name: 'Visitor', guest_email: 'v@x.com', subject: 'Partnership' }),
    ]);
  });
});

describe('ticketFromStore', () => {
  const input = { name: 'Shopper', email: 'S@X.com', phone: ' +919000000001 ', subject: 'Late order', message: 'Where is it?', order_no: 'ORD-9' };

  it('announces the saved store ticket with the shopper phone', async () => {
    await expect(ticketFromStore(null, input)).resolves.toEqual({ ticket_no: 'ST-00CAFE' });
    expect(announceTicket).toHaveBeenCalledWith(
      expect.objectContaining({ _id: TICKET_ID, source: 'STORE', guest_email: 's@x.com', subject: '[ORD-9] Late order' }),
      { phone: '+919000000001' }
    );
  });

  it('passes an empty phone when none was given', async () => {
    await ticketFromStore(null, { ...input, phone: null });
    expect(announceTicket.mock.calls[0][1]).toEqual({ phone: '' });
  });

  it('announces nothing when the message is refused', async () => {
    await expect(ticketFromStore(null, { ...input, message: '  ' })).rejects.toThrow('Message is required');
    expect(ticketCreate).not.toHaveBeenCalled();
    expect(announceTicket).not.toHaveBeenCalled();
  });
});
