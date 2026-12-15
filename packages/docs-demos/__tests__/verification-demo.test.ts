import { describe, expect, it } from 'vitest';
import verificationDemos from '../src/demos/verification';

/** The verification demos the Tech portal's Package Documentation runs: what the KYC one says for its mock and for an edited one. */

type Answer = Record<string, unknown>;
const demos = verificationDemos.demos as unknown as { id: string; mock: unknown; compute: (mock: unknown) => Answer }[];
const kyc = demos.find((demo) => demo.id === 'kyc');
if (!kyc) throw new Error('the kyc demo is missing');
const baseMock = kyc.mock as { bank: Record<string, string>; row: Record<string, unknown> };

describe('verification demos — kyc', () => {
  it('accepts the sample numbers and shows what each form sends', () => {
    const answer = kyc.compute(kyc.mock);
    expect(answer.Aadhaar).toBe('accepted');
    expect(answer['Aadhaar sent as']).toBe('499118665246');
    expect(answer.PAN).toBe('accepted');
    expect(answer['PAN sent as']).toBe('ABCDE1234F');
    expect(answer.Bank).toBe('accepted');
    expect(answer['Sent to submitBankVerification']).toEqual({
      payout_method: 'IMPS',
      account_holder_name: 'Asha Rao',
      account_number: '123456789012',
      ifsc_code: 'HDFC0001234',
    });
    expect(answer['Account on file']).toBe('IMPS · ••••9012 · HDFC0001234');
    expect(answer['Note under the chip']).toBe('Confirmed by your bank.');
    expect(answer['Daily checks used up']).toBe(false);
  });

  it('names each refusal by field when the numbers are wrong', () => {
    const answer = kyc.compute({
      ...baseMock,
      aadhaar: '2341 2341 2345',
      pan: 'ABCD',
      bank: { ...baseMock.bank, payout_method: 'UPI', upi_id: '' },
    });
    expect(answer.Aadhaar).toEqual(['value: Enter the 12-digit Aadhaar number exactly as printed on the card']);
    expect(answer.PAN).toEqual(['value: Enter the 10-character PAN, such as ABCDE1234F']);
    expect(answer.Bank).toEqual(['upi_id: Enter your UPI ID']);
  });

  it('has no note for a failed row and stops once the daily checks are used up', () => {
    const answer = kyc.compute({ ...baseMock, row: { ...baseMock.row, status: 'REJECTED', bank_attempts_left: 0 } });
    expect(answer['Note under the chip']).toBeNull();
    expect(answer['Daily checks used up']).toBe(true);
  });
});

describe('verification demos — roster', () => {
  const roster = demos.find((demo) => demo.id === 'roster');
  if (!roster) throw new Error('the roster demo is missing');
  const mock = roster.mock as { items: Record<string, unknown>[]; options: Record<string, boolean> };

  it('sends the PAN to review while no vendor checks it, and verifies it at once when one does', () => {
    expect(roster.compute(mock)['PAN card asks for']).toBe('Submit for review');
    expect(roster.compute({ ...mock, options: { ...mock.options, pan_auto_check: true } })['PAN card asks for']).toBe('Verify PAN');
  });

  it('prints the vendor note only on a row a vendor looked at', () => {
    const items = mock.items.map((item) =>
      item.type === 'PAN' ? { ...item, status: 'PENDING', vendor_check: { state: 'MISMATCH', registered_name: 'A RAO' } } : item,
    );
    const rows = roster.compute({ ...mock, items })['Row state'] as { type: string; vendorNote: string | null }[];
    expect(rows.find((row) => row.type === 'PAN')?.vendorNote).toBe('The official record has a different name. Our team will review it.');
    expect(rows.find((row) => row.type === 'IDENTITY')?.vendorNote).toBeNull();
  });
});

describe('verification demos — phone and WhatsApp', () => {
  const contact = demos.find((demo) => demo.id === 'contact');
  if (!contact) throw new Error('the contact demo is missing');
  const rows = (contact.mock as { rows: Record<string, unknown>[] }).rows;
  type Row = { type: string; accordion: string; onFile: string | null; offersCode: boolean; codeSentLine: string | null; noNumber: string | null };

  it('offers an SMS code for an unproved phone and shows a verified WhatsApp green and closed', () => {
    const [phone, whatsapp] = contact.compute(contact.mock).Rows as Row[];
    expect(phone).toMatchObject({
      type: 'PHONE',
      accordion: 'yellow, open',
      onFile: 'Number on file: +91 ******5678',
      offersCode: true,
      codeSentLine: 'Code sent by SMS to',
    });
    expect(whatsapp).toMatchObject({ type: 'WHATSAPP', accordion: 'green, closed', offersCode: false, codeSentLine: 'Code sent on WhatsApp to' });
  });

  it('offers no code when there is no number on file, and says where to add it', () => {
    const [, whatsapp] = contact.compute({ rows: rows.map((row) => ({ ...row, status: 'NOT_SUBMITTED', contact_number: null })) }).Rows as Row[];
    expect(whatsapp.offersCode).toBe(false);
    expect(whatsapp.onFile).toBeNull();
    expect(whatsapp.noNumber).toBe('Add your WhatsApp number in your profile, then verify it here.');
  });

  it('has no contact copy for a row that is not a number', () => {
    const [row] = contact.compute({ rows: [{ ...rows[0], type: 'EMAIL', contact_number: null }] }).Rows as (Row & { note: string | null })[];
    expect(row).toMatchObject({ offersCode: false, note: null, codeSentLine: null, noNumber: null });
  });
});

describe('verification demos — record-check', () => {
  const record = demos.find((demo) => demo.id === 'record-check');
  if (!record) throw new Error('the record-check demo is missing');
  const check = (record.mock as { check: Record<string, unknown> }).check;
  const answer = (over: Record<string, unknown>) => record.compute({ check: { ...check, ...over } });

  it('offers the check on a complete, unverified account and masks the account', () => {
    expect(answer({})).toMatchObject({ Button: 'offered', Account: '••••4321', Chip: { tone: 'neutral' } });
  });

  it('stops offering the check once it is running or verified, or when the details are incomplete', () => {
    expect(answer({ status: 'IN_PROGRESS' })).toMatchObject({ Button: 'hidden', Chip: { tone: 'pending' } });
    expect(answer({ status: 'VERIFIED' })).toMatchObject({ Button: 'hidden', Chip: { tone: 'success' } });
    expect(answer({ can_check: false })).toMatchObject({ Button: 'hidden' });
  });

  it('shows no account when none is saved', () => {
    expect(answer({ destination_last4: '' }).Account).toBeNull();
  });
});
