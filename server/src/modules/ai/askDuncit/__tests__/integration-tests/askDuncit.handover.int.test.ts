/**
 * Handing a conversation to a person, against a real database: one ticket per
 * conversation, named again however often it is asked, and only for the
 * asker's own. Only the ticket desk is replaced.
 */
jest.mock('@modules/support/ticket/ticket.service', () => ({ ticketService: { createTicket: jest.fn(), statusOf: jest.fn() } }));

import { Types } from 'mongoose';
import { ticketService } from '@modules/support/ticket/ticket.service';
import { AskDuncitConversationModel } from '../../conversation/askDuncitConversation.model';
import { handOver } from '../../handover/askDuncit.handover';
import type { TurnContext } from '../../turn/askDuncit.context';

const createTicket = ticketService.createTicket as jest.Mock;
const statusOf = ticketService.statusOf as jest.Mock;
const ME = new Types.ObjectId().toString();
const ctx = { user: { id: ME }, actor: { user_id: ME, role_key: 'MEMBER' }, settings: { features: { handover: true } } } as unknown as TurnContext;

const conversationOf = async (userId: string, extra: object = {}) =>
  String((await AskDuncitConversationModel.create({ user_id: userId, role_key: 'MEMBER', title: 'Refund', ...extra }))._id);
const codeOf = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (e) {
    return (e as { extensions?: { code?: string } }).extensions?.code;
  }
  throw new Error('expected a refusal');
};

beforeEach(() => {
  createTicket.mockReset().mockResolvedValue({ id: 't1', ticket_no: 'ST-1' });
  statusOf.mockReset().mockResolvedValue({ id: 't1', ticket_no: 'ST-1', status: 'OPEN' });
});

it('opens one ticket, and names the same one when asked again', async () => {
  const id = await conversationOf(ME);
  expect(await handOver(ctx, id, 'SUPPORT', 'help')).toMatchObject({ ticket_id: 't1', ticket_no: 'ST-1', already: false });
  expect(await handOver(ctx, id, 'SUPPORT', 'help')).toMatchObject({ ticket_id: 't1', ticket_no: 'ST-1', already: true });
  expect(createTicket).toHaveBeenCalledTimes(1);
  expect(statusOf).toHaveBeenCalledWith('t1');
  statusOf.mockResolvedValue(null);
  expect(await handOver(ctx, id, 'SUPPORT', 'help')).toMatchObject({ ticket_id: 't1', ticket_no: '', already: true });
});

it('answers NOT_FOUND for a malformed id, a deleted conversation and someone else’s', async () => {
  const deleted = await conversationOf(ME, { deleted_at: new Date() });
  const theirs = await conversationOf(new Types.ObjectId().toString());
  for (const id of ['temp-1', deleted, theirs]) expect(await codeOf(handOver(ctx, id, 'SUPPORT', ''))).toBe('NOT_FOUND');
  expect(createTicket).not.toHaveBeenCalled();
});
