const sendEmail = jest.fn();
const whatsappSend = jest.fn();
jest.mock('@services/email/email.service', () => ({ sendEmail: (...a: unknown[]) => sendEmail(...a) }));
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: { send: (...a: unknown[]) => whatsappSend(...a) } }));
jest.mock('@services/notify/notify.recipients', () => ({ loadNotifyRecipients: jest.fn().mockResolvedValue(new Map()) }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn().mockResolvedValue({ websiteUrl: 'https://duncit.example.test/' }) }));

import { alertBankAccountChanged, bankAccountChanged } from '../../bankAccount.notify';

const account = { payout_method: 'IMPS', account_holder_name: 'Asha', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' };
const base = { recordId: 'r1', userId: 'u1' as never, name: 'Asha', email: 'asha@example.test', account };

beforeEach(() => jest.clearAllMocks());

describe('bankAccountChanged', () => {
  it('is true only when the destination moves', () => {
    expect(bankAccountChanged(account, { ...account, account_number: '999999999999' })).toBe(true);
    expect(bankAccountChanged(account, { ...account, upi_id: 'a@b' })).toBe(true);
    expect(bankAccountChanged(account, { ...account, account_holder_name: 'Other' })).toBe(false);
    expect(bankAccountChanged(null, undefined)).toBe(false);
  });
});

describe('alertBankAccountChanged', () => {
  it('tells a host by email and WhatsApp', async () => {
    await alertBankAccountChanged({ ...base, audience: 'HOST' });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'asha@example.test', template: 'bank-details-changed' }));
    expect(whatsappSend).toHaveBeenCalledWith(expect.objectContaining({ event: 'HOST_BANK_DETAILS_CHANGED' }));
  });

  it('tells a venue with its own WhatsApp template', async () => {
    await alertBankAccountChanged({ ...base, audience: 'VENUE' });
    expect(whatsappSend).toHaveBeenCalledWith(expect.objectContaining({ event: 'VENUE_BANK_DETAILS_CHANGED' }));
  });

  it('tells a club admin by email only — there is no WhatsApp template for them', async () => {
    await alertBankAccountChanged({ ...base, audience: 'CLUB_ADMIN' });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(whatsappSend).not.toHaveBeenCalled();
  });

  it('skips the email when there is no address, and never throws', async () => {
    await alertBankAccountChanged({ ...base, audience: 'CLUB_ADMIN', email: '' });
    expect(sendEmail).not.toHaveBeenCalled();
    sendEmail.mockRejectedValueOnce(new Error('smtp down'));
    await expect(alertBankAccountChanged({ ...base, audience: 'CLUB_ADMIN' })).resolves.toBeUndefined();
  });
});
