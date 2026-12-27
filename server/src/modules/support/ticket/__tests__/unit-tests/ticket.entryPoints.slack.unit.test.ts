/**
 * Website-contact tickets → Support Slack alert. What matters: it announces the
 * SAVED ticket, so its id, source and guest fields are the stored ones.
 */
const announceTicket = jest.fn();
const ticketCreate = jest.fn();

jest.mock('../../ticket.slack', () => ({
  announceTicket: (...a: unknown[]) => announceTicket(...a),
}));
jest.mock('../../ticket.model', () => ({ TicketModel: { create: (a: unknown) => ticketCreate(a) } }));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { findOne: () => ({ select: () => ({ lean: async () => null }) }) },
}));

import { Types } from 'mongoose';
import { ticketFromContact } from '../../ticket.fromContact';

const TICKET_ID = new Types.ObjectId('65aa0000000000000000cafe');

beforeEach(() => {
  jest.clearAllMocks();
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
