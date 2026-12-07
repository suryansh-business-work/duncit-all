/**
 * New-ticket Slack hook. What matters: the ST-<id tail> reference, the ticket
 * page link, subject + first message as summary, the requester (passed in, or
 * the guest fields), and APP as the source when none is stored.
 */
const queueSlackAlert = jest.fn();
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({
  queueSlackAlert: (...args: unknown[]) => queueSlackAlert(...args),
}));

import { Types } from 'mongoose';
import { announceTicket } from '../../ticket.slack';

const F = (key: string) => `email.slackAlert.field.${key}`;
const id = new Types.ObjectId('64b7f0c2a1b2c3d4e5f6a7b8');

beforeEach(() => queueSlackAlert.mockReset());

describe('announceTicket', () => {
  it('announces a ticket with the requester passed in', () => {
    announceTicket(
      {
        _id: id,
        subject: 'Refund not received',
        category: 'PAYMENT',
        priority: 'HIGH',
        source: 'EMAIL',
        guest_name: 'Guest',
        guest_email: 'guest@x.com',
        pod_title: 'Pottery',
        messages: [{ body_text: 'Paid twice' }],
      },
      { name: 'Asha', email: 'asha@x.com', phone: '+910000000001' }
    );
    expect(queueSlackAlert).toHaveBeenCalledWith({
      event: 'SUPPORT_TICKET',
      entityId: '64b7f0c2a1b2c3d4e5f6a7b8',
      reference: 'ST-F6A7B8',
      path: '/tickets/64b7f0c2a1b2c3d4e5f6a7b8',
      summary: 'Refund not received\n\nPaid twice',
      fields: [
        { label: F('user'), value: 'Asha' },
        { label: F('email'), value: 'asha@x.com' },
        { label: F('phone'), value: '+910000000001' },
        { label: F('category'), value: 'PAYMENT' },
        { label: F('priority'), value: 'HIGH' },
        { label: F('source'), value: 'EMAIL' },
        { label: F('pod'), value: 'Pottery' },
      ],
    });
  });

  it('falls back to the guest fields, APP source and subject-only summary', () => {
    announceTicket({ _id: 'abc123def', subject: 'Hello', guest_name: 'Guest', guest_email: 'g@x.com', source: null, messages: [] });
    const notice = queueSlackAlert.mock.calls[0][0];
    expect(notice.reference).toBe('ST-123DEF');
    expect(notice.summary).toBe('Hello');
    expect(notice.fields).toEqual([
      { label: F('user'), value: 'Guest' },
      { label: F('email'), value: 'g@x.com' },
      { label: F('phone'), value: undefined },
      { label: F('category'), value: undefined },
      { label: F('priority'), value: undefined },
      { label: F('source'), value: 'APP' },
      { label: F('pod'), value: undefined },
    ]);
  });

  it('uses the guest fields when the requester has blank values, and no messages array', () => {
    announceTicket({ _id: 'x00001', subject: 'S' }, { name: '', email: null });
    const notice = queueSlackAlert.mock.calls[0][0];
    expect(notice.summary).toBe('S');
    expect(notice.fields[0]).toEqual({ label: F('user'), value: undefined });
    expect(notice.fields[1]).toEqual({ label: F('email'), value: undefined });
  });
});
