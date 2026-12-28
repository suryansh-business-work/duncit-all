// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import type { StoreTicket } from '../graphql/support';
import { order } from './support/fixtures';
import { openStore, setUpStoreApp, signInAs } from './support/store-app';

/** Help with an order: asked from the order history or the order, answered and continued in the same place. */

setUpStoreApp();

const AT = '2026-12-26T10:00:00.000Z';
const said = (id: string, author: 'SHOPPER' | 'STAFF' | 'SYSTEM', body: string) => ({ __typename: 'StoreSupportTicketMessage', id, author, body, created_at: AT });
const ticket = (over: Partial<StoreTicket> = {}) => ({ __typename: 'StoreShopperTicket', id: 't1', ticket_no: 'SST-000001', order_no: 'DUN-1', subject: 'Late parcel', status: 'PENDING', can_reply: true, messages: [said('m1', 'SHOPPER', 'Where is it?'), said('m2', 'STAFF', 'On its way'), said('m3', 'SYSTEM', 'Moved here')], last_message_at: AT, ...over });
const created = { storeCreateSupportTicket: { __typename: 'StoreSupportTicketResult', ticket_no: 'SST-000002' } };

type Store = Awaited<ReturnType<typeof openStore>>;
const write = async ({ user }: Store, subject: string, message: string) => {
  const dialog = await screen.findByRole('dialog', { name: 'Get help with order DUN-1' });
  await user.type(within(dialog).getByRole('textbox', { name: /Subject/ }), subject);
  await user.type(within(dialog).getByRole('textbox', { name: /Message/ }), message);
  await user.click(within(dialog).getByRole('button', { name: 'Send ticket' }));
  return dialog;
};

describe('order history', () => {
  it('raises a ticket about the order it was opened from', async () => {
    const store = await openStore('/account/orders', { ...signInAs(), EcommStoreMyOrders: { storeMyOrders: [order()] }, EcommStoreCreateSupportTicket: created });
    await store.user.click(await screen.findByRole('button', { name: 'Get help with order DUN-1' }));
    const dialog = await write(store, 'Late parcel', 'Where is it?');
    expect(await within(dialog).findByText(/ticket SST-000002 is with our team/)).toBeTruthy();
    expect(within(dialog).queryByRole('textbox', { name: /Order number/ })).toBeNull();
    expect(store.asked('EcommStoreCreateSupportTicket')).toEqual([
      { input: { name: 'Aarav Sharma', email: 'aarav@example.com', phone: '9000000000', subject: 'Late parcel', category: 'BOOKING', message: 'Where is it?', order_no: 'DUN-1' } },
    ]);
    await store.user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('a guest’s order', () => {
  it('shows a new ticket as soon as it is raised, proved by the order’s key', async () => {
    let tickets: unknown[] = [];
    const store = await openStore('/track?order=DUN-1&key=k-1', {
      EcommStoreOrder: { storeOrder: order({ shipping_address: null }) },
      EcommStoreOrderReturns: { storeOrderReturns: [] },
      EcommStoreOrderTickets: () => ({ storeOrderSupportTickets: tickets }),
      EcommStoreCreateSupportTicket: () => {
        tickets = [ticket({ status: 'OPEN' })];
        return created;
      },
    });
    await store.user.click(await screen.findByRole('button', { name: 'Get help with order DUN-1' }));
    expect(screen.queryByText('Support tickets for this order')).toBeNull();
    const dialog = await screen.findByRole('dialog');
    await store.user.type(within(dialog).getByRole('textbox', { name: /Your name/ }), 'Asha');
    await store.user.type(within(dialog).getByRole('textbox', { name: /Email/ }), 'asha@x.com');
    await write(store, 'Late parcel', 'Where is it?');

    expect(await screen.findByText('Support tickets for this order')).toBeTruthy();
    expect(screen.getByText('With our team')).toBeTruthy();
    expect(store.asked('EcommStoreCreateSupportTicket')[0]).toMatchObject({ input: { order_no: 'DUN-1', access_key: 'k-1', name: 'Asha', phone: null } });
    expect(store.asked('EcommStoreOrderTickets')).toEqual([{ order_no: 'DUN-1', access_key: 'k-1' }, { order_no: 'DUN-1', access_key: 'k-1' }]);
  });

  it('is answered with the same key', async () => {
    const store = await openStore('/track?order=DUN-1&key=k-1', {
      EcommStoreOrder: { storeOrder: order() },
      EcommStoreOrderReturns: { storeOrderReturns: [] },
      EcommStoreOrderTickets: { storeOrderSupportTickets: [ticket()] },
      EcommStoreReplyTicket: { storeReplySupportTicket: ticket({ status: 'OPEN', messages: [said('m1', 'SHOPPER', 'Where is it?'), said('m4', 'SHOPPER', 'Thank you')] }) },
    });
    await store.user.click(await screen.findByRole('button', { name: /Late parcel/ }));
    await store.user.type(screen.getByRole('textbox', { name: /Your reply/ }), 'Thank you');
    await store.user.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('With our team')).toBeTruthy();
    expect(store.asked('EcommStoreReplyTicket')).toEqual([{ id: 't1', message: 'Thank you', access_key: 'k-1' }]);
    await waitFor(() => expect((screen.getByRole('textbox', { name: /Your reply/ }) as HTMLTextAreaElement).value).toBe(''));
  });
});

describe('/account/support', () => {
  it('lists every ticket with its conversation, and refuses a reply only on a closed one', async () => {
    const store = await openStore('/account/support', {
      ...signInAs(),
      EcommStoreMyOrders: { storeMyOrders: [] },
      EcommStoreMyTickets: { storeMySupportTickets: [ticket(), ticket({ id: 't2', ticket_no: 'SST-000003', subject: 'Food question', order_no: '', status: 'CLOSED', can_reply: false })] },
      EcommStoreReplyTicket: () => {
        throw new Error('Too many messages');
      },
    });
    expect(await screen.findByRole('link', { name: /Your questions and our answers/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Raise a support ticket' }).getAttribute('href')).toBe('/contact');

    await store.user.click(screen.getByRole('button', { name: /Late parcel/ }));
    const lines = within(screen.getByRole('list', { name: 'Conversation' })).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent?.split(' · ')[0])).toEqual(['You', 'Pet store team', 'Note']);
    await store.user.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('Tell us what happened')).toBeTruthy();
    await store.user.type(screen.getByRole('textbox', { name: /Your reply/ }), 'Hello');
    await store.user.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('Too many messages')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: /Your reply/ }) as HTMLTextAreaElement).value).toBe('Hello');

    await store.user.click(screen.getByRole('button', { name: /Food question/ }));
    expect(await screen.findByText(/This ticket is closed/)).toBeTruthy();
  });

  it('says so when there are none, and why when they cannot be read', async () => {
    const orders = { EcommStoreMyOrders: { storeMyOrders: [] } };
    const none = await openStore('/account/support', { ...signInAs(), ...orders, EcommStoreMyTickets: { storeMySupportTickets: [] } });
    expect(await screen.findByText('No support tickets')).toBeTruthy();
    none.unmount();
    await openStore('/account/support', { ...signInAs(), ...orders });
    expect(await screen.findByText('No answer for EcommStoreMyTickets')).toBeTruthy();
  });
});

describe('the contact page', () => {
  it('still asks for the order number, and says why a ticket was not sent', async () => {
    const store = await openStore('/contact', {
      EcommStoreCreateSupportTicket: () => {
        throw new Error('Enter a valid email address');
      },
    });
    await store.user.type(await screen.findByRole('textbox', { name: /Your name/ }), 'Asha');
    await store.user.type(screen.getByTestId('support-ticket-email').querySelector('input') as HTMLInputElement, 'asha@x.com');
    await store.user.type(screen.getByRole('textbox', { name: /Order number/ }), 'DUN-7');
    await store.user.type(screen.getByRole('textbox', { name: /Subject/ }), 'Food');
    await store.user.type(screen.getByRole('textbox', { name: /Message/ }), 'Is it fresh?');
    await store.user.click(screen.getByRole('button', { name: 'Send ticket' }));
    expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
    expect(store.asked('EcommStoreCreateSupportTicket')).toEqual([
      { input: { name: 'Asha', email: 'asha@x.com', phone: null, subject: 'Food', category: 'GENERAL', message: 'Is it fresh?', order_no: 'DUN-7' } },
    ]);
  });
});
