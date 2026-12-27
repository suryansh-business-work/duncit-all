// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';

import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';

setUpStoreApp();
afterEach(() => { vi.useRealTimers(); });

const OFFER = { discount_pct: 10, min_order_amount: 0, new_customers_only: true, delay_seconds: 60, body: 'Plus a winter guide.', gift_label: '', whatsapp_text: 'Offers on WhatsApp', email_text: 'Offers by email', __typename: 'StoreOfferPopup' };
const CLAIMED = { code: 'WELCOME10', discount_pct: 10, gift_label: '', gift_url: '', __typename: 'StoreClaimedOffer' };

/** The store with the popup on, and a clock the test moves. */
async function open(path = '/contact', offer: object | null = {}, answers: Answers = {}) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'], shouldAdvanceTime: true });
  const view = await openStore(path, { EcommStoreOfferPopup: { storeOfferPopup: offer && { ...OFFER, ...offer } }, EcommStoreClaimOffer: { storeClaimOffer: CLAIMED }, ...answers });
  await waitFor(() => expect(view.asked('EcommStoreOfferPopup')).toHaveLength(1));
  await act(async () => { await vi.advanceTimersByTimeAsync(50); });
  return view;
}
const wait = (seconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000); });
const popup = () => screen.queryByRole('dialog', { name: /% off your/ });

describe('the offer popup', () => {
  it('waits its time, asks with both boxes empty, and gives the code either way', async () => {
    const { asked } = await open();
    await wait(50);
    expect(popup()).toBeNull();
    await wait(11);
    const dialog = within(screen.getByRole('dialog', { name: '10% off your first order' }));
    expect(dialog.getByText('Plus a winter guide.')).toBeTruthy();
    for (const box of dialog.getAllByRole('checkbox')) expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(dialog.getByRole('button', { name: 'Get my code' }));
    expect(await dialog.findByText('Enter your name')).toBeTruthy();
    expect(dialog.getByText('Enter a 10-digit mobile number or an email address')).toBeTruthy();
    fireEvent.change(dialog.getByRole('textbox', { name: /Your name/ }), { target: { value: 'Asha' } });
    fireEvent.change(dialog.getByRole('textbox', { name: /WhatsApp number/ }), { target: { value: '98110 00000' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Get my code' }));
    expect(await dialog.findByRole('button', { name: 'Copy the code WELCOME10' })).toBeTruthy();
    expect(asked('EcommStoreClaimOffer')).toEqual([{ input: { name: 'Asha', contact: '98110 00000', whatsapp_ok: false, email_ok: false } }]);
    expect(localStorage.getItem('ecomm_offer_seen')).toBe('claimed');
    fireEvent.click(dialog.getByRole('button', { name: 'Start shopping' }));
    await waitFor(() => expect(popup()).toBeNull());
  });

  it('sends a yes only for the box that was ticked, and shows the gift', async () => {
    const { asked } = await open('/contact', { new_customers_only: false, min_order_amount: 299 }, { EcommStoreClaimOffer: { storeClaimOffer: { ...CLAIMED, gift_url: 'https://img.test/guide.pdf' } } });
    await wait(61);
    const dialog = within(screen.getByRole('dialog', { name: '10% off your order' }));
    expect(dialog.getByText(/On orders of .*299/)).toBeTruthy();
    fireEvent.change(dialog.getByRole('textbox', { name: /Your name/ }), { target: { value: 'Asha' } });
    fireEvent.change(dialog.getByRole('textbox', { name: /WhatsApp number/ }), { target: { value: 'asha@example.com' } });
    fireEvent.click(dialog.getByRole('checkbox', { name: 'Offers by email' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Get my code' }));
    expect((await dialog.findByRole('link', { name: /Open your gift/ })).getAttribute('href')).toBe('https://img.test/guide.pdf');
    expect(asked('EcommStoreClaimOffer')[0]).toMatchObject({ input: { whatsapp_ok: false, email_ok: true } });
  });

  it('says why there is no code', async () => {
    await open('/contact', {}, { EcommStoreClaimOffer: () => { throw new Error('This offer has ended'); } });
    await wait(61);
    fireEvent.change(screen.getByRole('textbox', { name: /Your name/ }), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByRole('textbox', { name: /WhatsApp number/ }), { target: { value: '9811000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Get my code' }));
    expect(await screen.findByText('This offer has ended')).toBeTruthy();
  });

  it('shows once a day, and leaves when closed', async () => {
    await open();
    await wait(61);
    fireEvent.click(within(popup() as HTMLElement).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(popup()).toBeNull());
    await wait(120);
    expect(popup()).toBeNull();
    expect(localStorage.getItem('ecomm_offer_seen')).toBe(new Date().toDateString());
  });

  it('never stands over the cart page, and lets an open menu finish', async () => {
    const { unmount } = await open('/cart');
    await wait(90);
    expect(popup()).toBeNull();
    unmount();
    localStorage.removeItem('ecomm_offer_seen');
    // The clock counts from when the store was opened: 90 seconds of it are gone.
    await open('/contact', { delay_seconds: 120 });
    fireEvent.click(screen.getByTestId('header-cart'));
    expect(await screen.findByRole('dialog', { name: 'Your cart' })).toBeTruthy();
    await wait(35);
    expect(popup()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close cart' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await wait(6);
    expect(popup()).toBeTruthy();
  });

  it('is not even asked for once someone has their code', async () => {
    localStorage.setItem('ecomm_offer_seen', 'claimed');
    const { asked } = await openStore('/contact');
    expect(asked('EcommStoreOfferPopup')).toEqual([]);
  });
});
