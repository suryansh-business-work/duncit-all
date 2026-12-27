import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import App from '../../src/App';
import { appConfig } from '../../src/config/app-config';
import OrderTicketsCard from '../../src/pages/orders/order-detail/OrderTicketsCard';
import { renderConsole } from './harness';

/** The pet store's own inbox: read, answer and settle a shopper's ticket, and find it from its order. */

const AT = '2026-12-20T10:00:00.000Z';
const said = (id: string, author: string, body: string, staff_name = '') => ({ id, author, staff_name, body, created_at: AT, __typename: 'StoreSupportTicketStaffMessage' });
const row = (over = {}) => ({ id: 't1', ticket_no: 'SST-000001', name: 'Asha Rao', email: 'asha@x.com', phone: '9876543210', is_guest: true, order_no: 'PET-9', order_id: 'o9', subject: 'Late parcel', category: 'BOOKING', status: 'OPEN', last_message_at: AT, created_at: AT, __typename: 'StoreSupportTicket', ...over });
const ticket = (over = {}) => ({ ...row(), order_verified: true, can_reply: true, messages: [said('m1', 'SHOPPER', 'Where is it?')], ...over });

const openTicket = (over = {}, answers = {}) => renderConsole(<App />, { StoreSupportTicket: { storeSupportTicket: ticket(over) }, ...answers }, '/support/t1');
const replyBox = () => screen.getByRole('textbox', { name: /ecommPortal\.support\.reply/ });

describe('the ticket list', () => {
  it('is in the sidebar, and a row opens its ticket', async () => {
    const support = appConfig.nav.find((entry) => entry.label === 'Support');
    expect(support?.children?.map((child) => child.to)).toEqual(['/support']);

    const { asked } = renderConsole(
      <App />,
      {
        StoreSupportTicketsTable: { storeSupportTicketsTable: { total: 1, rows: [row({ category: 'SAFETY' })], __typename: 'StoreSupportTicketTablePage' } },
        StoreSupportTicket: { storeSupportTicket: ticket() },
      },
      '/support',
    );
    const line = await screen.findByRole('row');
    for (const words of ['SST-000001', 'Asha Rao', 'Late parcel', 'PET-9', 'SAFETY', 'ecommPortal.ticketStatus.open']) expect(within(line).getByText(words)).toBeTruthy();
    // What the grid searches, sorts and exports for the cells drawn as more than text.
    const values = within(line).getAllByRole('cell').map((cell) => cell.dataset.value);
    expect(values).toEqual(['SST-000001', 'Asha Rao', '', '', 'SAFETY', 'ecommPortal.ticketStatus.open', '']);
    expect(screen.getByRole('link', { name: 'ecommPortal.common.opensInNewTab' }).getAttribute('href')).toMatch(/\/contact$/);

    fireEvent.click(line);
    expect(await screen.findByRole('heading', { name: 'SST-000001' })).toBeTruthy();
    expect(asked('StoreSupportTicket')).toEqual([{ id: 't1' }]);
  });
});

describe('one ticket', () => {
  it('shows who said what, and links to the order', async () => {
    openTicket({ messages: [said('m1', 'SHOPPER', 'Where is it?'), said('m2', 'STAFF', 'Checking', 'Neha'), said('m3', 'STAFF', 'Sent'), said('m4', 'SYSTEM', 'Moved')] });
    const lines = within(await screen.findByRole('list', { name: 'ecommPortal.support.conversation' })).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent?.split(' · ')[0])).toEqual(['Asha Rao', 'Neha', 'ecommPortal.support.team', 'ecommPortal.support.systemNote']);
    expect(screen.getByRole('link', { name: 'PET-9' }).getAttribute('href')).toBe('/orders/o9');
    expect(screen.queryByText('ecommPortal.support.orderUnproved')).toBeNull();
  });

  it('warns when the order was only typed, and links nowhere when none matches', async () => {
    const { unmount } = openTicket({ order_verified: false });
    expect(await screen.findByText('ecommPortal.support.orderUnproved')).toBeTruthy();
    unmount();
    const typed = openTicket({ order_id: null, order_verified: false });
    expect(await screen.findByText('PET-9')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'PET-9' })).toBeNull();
    typed.unmount();
    openTicket({ order_id: null, order_no: '', phone: '', order_verified: false });
    expect(await screen.findAllByText('—')).toHaveLength(2);
  });

  it('sends a reply, shows it and empties the box', async () => {
    const answered = ticket({ status: 'PENDING', messages: [said('m1', 'SHOPPER', 'Where is it?'), said('m2', 'STAFF', 'Tomorrow', 'Neha')] });
    const { asked } = openTicket({}, { StoreAnswerSupportTicket: { storeAnswerSupportTicket: answered } });
    await screen.findByText('Where is it?');
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.support.sendReply' }));
    expect(await screen.findByText('ecommPortal.form.required')).toBeTruthy();
    expect(asked('StoreAnswerSupportTicket')).toEqual([]);

    fireEvent.change(replyBox(), { target: { value: ' Tomorrow ' } });
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.support.sendReply' }));
    expect(await screen.findByText('Tomorrow')).toBeTruthy();
    expect(asked('StoreAnswerSupportTicket')).toEqual([{ id: 't1', message: 'Tomorrow' }]);
    expect(screen.getByText('ecommPortal.ticketStatus.pending')).toBeTruthy();
    await waitFor(() => expect((replyBox() as HTMLTextAreaElement).value).toBe(''));
  });

  it('keeps what was typed when the server refuses it', async () => {
    openTicket({}, { StoreAnswerSupportTicket: new Error('Mail is down') });
    await screen.findByText('Where is it?');
    fireEvent.change(replyBox(), { target: { value: 'Tomorrow' } });
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.support.sendReply' }));
    expect(await screen.findByText('Mail is down')).toBeTruthy();
    expect((replyBox() as HTMLTextAreaElement).value).toBe('Tomorrow');
  });

  it('is settled in one click; a closed one can only be reopened', async () => {
    const { asked } = openTicket({}, { StoreSetSupportTicketStatus: { storeSetSupportTicketStatus: ticket({ status: 'CLOSED', can_reply: false }) } });
    expect(await screen.findByRole('button', { name: 'ecommPortal.support.resolve' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ecommPortal.support.close' }));
    expect(await screen.findByText('ecommPortal.support.closedHint')).toBeTruthy();
    expect(asked('StoreSetSupportTicketStatus')).toEqual([{ id: 't1', status: 'CLOSED' }]);
    expect(screen.getByRole('button', { name: 'ecommPortal.support.reopen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ecommPortal.support.close' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('says why when it cannot be read', async () => {
    renderConsole(<App />, { StoreSupportTicket: new Error('Ticket not found') }, '/support/t1');
    expect(await screen.findByText('Ticket not found')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'ecommPortal.support.ticket' })).toBeTruthy();
  });
});

describe('the tickets on an order', () => {
  it('each open their own page, and none says so', async () => {
    const { unmount, asked } = renderConsole(<OrderTicketsCard orderId="o9" />, { StoreSupportTicketsForOrder: { storeSupportTicketsForOrder: [row()] } });
    expect((await screen.findByRole('link', { name: 'SST-000001' })).getAttribute('href')).toBe('/support/t1');
    expect(screen.getByText('Late parcel')).toBeTruthy();
    expect(asked('StoreSupportTicketsForOrder')).toEqual([{ order_id: 'o9' }]);
    unmount();
    renderConsole(<OrderTicketsCard orderId="o9" />, { StoreSupportTicketsForOrder: { storeSupportTicketsForOrder: [] } });
    expect(await screen.findByText('ecommPortal.support.noOrderTickets')).toBeTruthy();
  });
});
