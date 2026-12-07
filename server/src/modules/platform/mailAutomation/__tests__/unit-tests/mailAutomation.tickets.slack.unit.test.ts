/**
 * Emailed support tickets → Support Slack alert. What matters: a mailbox rule
 * that files into the SUPPORT queue announces the saved ticket like every other
 * door; grievances (legal queue) are not announced on the tickets channel.
 */
const announceTicket = jest.fn();
const ticketCreate = jest.fn();
const grievanceCreate = jest.fn();

jest.mock('@modules/support/ticket/ticket.slack', () => ({ announceTicket: (...a: unknown[]) => announceTicket(...a) }));
jest.mock('@modules/support/ticket/ticket.model', () => ({ TicketModel: { create: (a: unknown) => ticketCreate(a) } }));
jest.mock('@modules/content/grievance/grievanceTicket.model', () => ({ GrievanceTicketModel: { create: (a: unknown) => grievanceCreate(a) } }));
jest.mock('@modules/support/feedback/feedback.model', () => ({
  FeedbackReportModel: {},
  ReportProblemConfigModel: {},
  nextReportNo: jest.fn(),
}));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { findOne: () => ({ select: () => ({ lean: async () => null }) }) },
}));

import { Types } from 'mongoose';
import { openTicketForEmail } from '../../mailAutomation.tickets';

const ID = new Types.ObjectId('65aa0000000000000000beef');
const mail = { fromEmail: 'sender@x.com', fromName: 'Sender', subject: 'Refund', bodyText: 'Please refund' };

beforeEach(() => {
  jest.clearAllMocks();
  ticketCreate.mockImplementation(async (f: Record<string, unknown>) => ({ _id: ID, ...f }));
  grievanceCreate.mockImplementation(async (f: Record<string, unknown>) => ({ _id: ID, grievance_no: 'GR-1', ...f }));
});

it('announces the saved email ticket', async () => {
  await expect(openTicketForEmail('SUPPORT', mail)).resolves.toEqual({ ticket_id: ID, ticket_no: 'ST-00BEEF' });
  expect(announceTicket).toHaveBeenCalledTimes(1);
  expect(announceTicket.mock.calls[0]).toEqual([
    expect.objectContaining({ _id: ID, source: 'EMAIL', guest_name: 'Sender', guest_email: 'sender@x.com', subject: 'Refund' }),
  ]);
});

it('does not announce a grievance on the tickets channel', async () => {
  await openTicketForEmail('GRIEVANCE', mail);
  expect(announceTicket).not.toHaveBeenCalled();
});
