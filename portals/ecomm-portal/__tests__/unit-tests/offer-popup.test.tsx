import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import OfferPopupPage from '../../src/pages/offer-popup/OfferPopupPage';
import { makePopupSchema, toPopupValues } from '../../src/pages/offer-popup/popup-form';
import { renderConsole } from './harness';

const POPUP = { enabled: false, coupon_code: '', delay_seconds: 60, body: '', gift_label: '', gift_url: '', whatsapp_text: 'WhatsApp offers', email_text: 'Email offers', __typename: 'StoreOfferPopupSettings' };
const contact = (over = {}) => ({
  id: 'k1', name: 'Asha', email: '', phone: '9811000000', whatsapp_agreed_at: '2026-12-20T10:00:00.000Z', whatsapp_text: 'WhatsApp offers', email_agreed_at: null, email_text: '', coupon_code: 'WELCOME10', created_at: '2026-12-20T10:00:00.000Z', __typename: 'StoreOfferContact', ...over,
});
const open = (rows: unknown[] = []) =>
  renderConsole(<OfferPopupPage />, {
    StoreAdminOfferPopup: { storeAdminOfferPopup: POPUP },
    StoreSaveOfferPopup: { storeSaveOfferPopup: POPUP },
    StoreOfferContactsTable: { storeOfferContactsTable: { total: rows.length, rows, __typename: 'P' } },
    StoreDeleteOfferContact: { storeDeleteOfferContact: true },
  });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));

describe('the offer popup page', () => {
  it('will not switch the popup on without a code, then saves it in capitals', async () => {
    const { asked } = open();
    fireEvent.click(await screen.findByRole('switch', { name: 'ecommPortal.offerPopup.enabled' }));
    save();
    expect(await screen.findByText('ecommPortal.offerPopup.codeRequired')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/ecommPortal\.coupons\.code/), { target: { value: 'welcome10' } });
    save();
    await waitFor(() => expect(asked('StoreSaveOfferPopup')).toHaveLength(1));
    expect(asked('StoreSaveOfferPopup')[0]).toEqual({ input: { enabled: true, coupon_code: 'WELCOME10', delay_seconds: 60, body: '', gift_label: '', gift_url: '', whatsapp_text: 'WhatsApp offers', email_text: 'Email offers' } });
  });

  it('shows what each person agreed to, filters to a yes, and deletes one', async () => {
    const { asked } = open([contact(), contact({ id: 'k2', name: 'Ravi', email: 'ravi@example.test', phone: '', whatsapp_agreed_at: null, whatsapp_text: '' })]);
    expect(await screen.findByText('9811000000')).toBeTruthy();
    expect(screen.getByText('ravi@example.test')).toBeTruthy();
    expect(screen.getAllByText('ecommPortal.offerPopup.yesOn')).toHaveLength(1);
    expect(screen.getAllByText('ecommPortal.offerPopup.no')).toHaveLength(3);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /ecommPortal\.offerPopup\.show/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'ecommPortal.offerPopup.whatsappYes' }));
    await waitFor(() => expect(asked('StoreOfferContactsTable').at(-1)).toMatchObject({ agreed: 'WHATSAPP' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'shell.a11y.deleteNamed' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'shell.common.delete' }));
    await waitFor(() => expect(asked('StoreDeleteOfferContact')).toEqual([{ id: 'k1' }]));
  });

  it('keeps the delay between 20 and 600 seconds', () => {
    const schema = makePopupSchema((key) => key);
    const at = (delay_seconds: string) => schema.safeParse({ ...toPopupValues(POPUP), delay_seconds }).success;
    expect([at('19'), at('20'), at('600'), at('601')]).toEqual([false, true, true, false]);
  });
});
